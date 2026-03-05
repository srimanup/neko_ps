import { useState, useEffect, useRef } from "react";
import { io, Socket } from "socket.io-client";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

import cat1 from "./assets/cats/cat1.png";
import cat2 from "./assets/cats/cat2.png";
import cat3 from "./assets/cats/cat3.png";
import cat4 from "./assets/cats/cat4.png";
import cat5 from "./assets/cats/cat5.png";

type FriendLocation = {
  userId: string;
  displayName: string;
  lat: number;
  lng: number;
};

type Friend = {
  _id: string;
  username: string;
  displayName: string;
  avatar?: string;
};

export default function App() {
  const [email, setEmail] = useState<string>("userA@mail.com");
  const [password, setPassword] = useState<string>("password");
  const [token, setToken] = useState<string | null>(null);
  const [friends, setFriends] = useState<Friend[]>([]);

  const [profileOpen, setProfileOpen] = useState(false);
  const [displayName, setDisplayName] = useState("");

  const catPool = [cat1, cat2, cat3, cat4, cat5];
  const myCatRef = useRef<string | null>(null);
  const friendCatsRef = useRef<Map<string, string>>(new Map());

  const mapContainer = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<Map<string, maplibregl.Marker>>(new Map());
  const selfMarkerRef = useRef<maplibregl.Marker | null>(null);
  const hasCenteredRef = useRef<boolean>(false);
  const friendPositionsRef = useRef<Map<string, [number, number]>>(new Map());


  useEffect(() => {
    const saved = localStorage.getItem("token");
    if (saved) setToken(saved);
  }, []);

  const logout = () => {
    localStorage.removeItem("token");
    setToken(null);
  };

  const login = async () => {
    const res = await fetch(`${import.meta.env.VITE_API_URL}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password })
    });

    const data = await res.json();
    localStorage.setItem("token", data.accessToken);
    setToken(data.accessToken);
  };

  // Initialize Map AFTER login
  useEffect(() => {
    if (!token) return;
    if (!mapContainer.current) return;

    const map = new maplibregl.Map({
      container: mapContainer.current,
      style: {
        version: 8,
        sources: {
          osm: {
            type: "raster",
            // tiles: [
            //   "https://a.tile.openstreetmap.org/{z}/{x}/{y}.png",
            //   "https://b.tile.openstreetmap.org/{z}/{x}/{y}.png",
            //   "https://c.tile.openstreetmap.org/{z}/{x}/{y}.png"
            // ],
            tiles: [
              "https://basemaps.cartocdn.com/light_nolabels/{z}/{x}/{y}{r}.png"
            ],
            tileSize: 256,
            attribution: "© OpenStreetMap contributors"
          }
        },
        layers: [
          {
            id: "osm-layer",
            type: "raster",
            source: "osm"
          }
        ]
      },
      center: [78.4867, 17.3850],
      zoom: 14
    });

    // map.addControl(new maplibregl.NavigationControl(), "top-right");
    mapRef.current = map;

    return () => map.remove();
  }, [token]);

  // Socket + GPS
  useEffect(() => {
    if (!token) return;
    if (!myCatRef.current) {
      const randomIndex = Math.floor(Math.random() * catPool.length);
      myCatRef.current = catPool[randomIndex];
    }

    const s: Socket = io(import.meta.env.VITE_API_URL, {
      auth: { token },
      transports: ["websocket"]
    });

    s.on("connect", () => {
      s.emit("map:join");
    });

     // Load friend list (basic profile info)
     fetch(`${import.meta.env.VITE_API_URL}/api/friends/list`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(res => res.json())
      .then(data => {
        // API might return { friends: [...] } or direct array
        if (Array.isArray(data)) {
          setFriends(data);
        } else if (Array.isArray(data.friends)) {
          setFriends(data.friends);
        } else {
          setFriends([]);
        }
      });

    // Initial friend positions
    s.on("friends:locations", (list: FriendLocation[]) => {
      if (!mapRef.current) return;

      list.forEach(friend => {
        const lngLat: [number, number] = [friend.lng, friend.lat];
        friendPositionsRef.current.set(friend.userId, lngLat);

        if (!markersRef.current.has(friend.userId)) {

          if (!friendCatsRef.current.has(friend.userId)) {
            const randomIndex = Math.floor(Math.random() * catPool.length);
            friendCatsRef.current.set(friend.userId, catPool[randomIndex]);
          }
          
          const wrapper = document.createElement("div");
          wrapper.style.display = "flex";
          wrapper.style.flexDirection = "column";
          wrapper.style.alignItems = "center";

          const img = document.createElement("img");
          img.src = friendCatsRef.current.get(friend.userId)!;
          img.style.width = "40px";
          img.style.height = "40px";
          img.style.imageRendering = "pixelated";

          const label = document.createElement("div");
          label.innerText =
            friends.find(f => f._id === friend.userId)?.displayName || "TEst";
          label.style.fontSize = "12px";
          label.style.color = "white";
          label.style.textShadow = "0 1px 2px black";
          label.style.marginTop = "2px";

          wrapper.appendChild(img);
          wrapper.appendChild(label);

          const marker = new maplibregl.Marker({element: wrapper})
            .setLngLat(lngLat)
            .addTo(mapRef.current!);

          markersRef.current.set(friend.userId, marker);
        }
      });
    });

    // Friend movement
    s.on("friend:moved", (data: FriendLocation) => {
      if (!mapRef.current) return;

      const lngLat: [number, number] = [data.lng, data.lat];
      const existingMarker = markersRef.current.get(data.userId);

      friendPositionsRef.current.set(data.userId, lngLat);

      if (existingMarker) {
        existingMarker.setLngLat(lngLat);
      } else {
        const el = document.createElement("img");
          el.src = friendCatsRef.current.get(data.userId)!;
          el.style.width = "40px";
          el.style.height = "40px";
          el.style.imageRendering = "pixelated";
          console.log("Using custom cat marker");
          const marker = new maplibregl.Marker({element: el})
            .setLngLat(lngLat)
            .addTo(mapRef.current);
        

        markersRef.current.set(data.userId, marker);
      }
    });

    s.on("friend:offline", ({ userId }) => {
      const marker = markersRef.current.get(userId);
      if (marker) {
        marker.remove();
        markersRef.current.delete(userId);
      }
    });

    // Geolocation
    let watchId: number;

    if ("geolocation" in navigator) {
      watchId = navigator.geolocation.watchPosition(
        pos => {
          const { latitude, longitude, accuracy } = pos.coords;
          const lngLat: [number, number] = [longitude, latitude];

          s.emit("location:update", {
            lat: latitude,
            lng: longitude,
            accuracy,
            timestamp: Date.now()
          });

          if (!mapRef.current) return;

          // Self marker
          if (!selfMarkerRef.current) {
            const el = document.createElement("img");
            el.src = myCatRef.current!;
            el.style.width = "40px";
            el.style.height = "40px";
            el.style.imageRendering = "pixelated";

            console.log("Creating RED TEST MARKER");

            selfMarkerRef.current = new maplibregl.Marker({element: el})
              .setLngLat(lngLat)
              .addTo(mapRef.current);
              console.log(selfMarkerRef.current.getElement());
          } else {
            selfMarkerRef.current.setLngLat(lngLat);
          }

          // Auto-focus ONLY first time
          if (!hasCenteredRef.current) {
            mapRef.current.easeTo({ center: lngLat, zoom: 15, duration: 800 });
            hasCenteredRef.current = true;
          }
        },
        err => console.log("GPS error", err),
        { enableHighAccuracy: true }
      );
    }

    return () => {
      navigator.geolocation.clearWatch(watchId);
      s.disconnect();
    };
  }, [token]);

  if (!token) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100">
        <div className="bg-white p-6 rounded-2xl shadow w-80">
          <h1 className="text-xl font-bold mb-4 text-black">Login</h1>
          <input
            className="border p-2 w-full mb-2 rounded text-black"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <input
            type="password"
            className="border p-2 w-full mb-4 rounded text-black"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <button
            className="bg-blue-500 text-white w-full py-2 rounded-xl"
            onClick={login}
          >
            Login
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0">
      {/* MAP */}
      <div ref={mapContainer} className="h-full w-full" />

      {/* TOP BAR */}
      <div className="absolute top-4 left-4 right-4 flex justify-between items-center z-10">
        <div
        onClick={() => setProfileOpen(!profileOpen)}
        className="w-12 h-12 rounded-full bg-gray-300 border-2 border-white shadow-md cursor-pointer"
        />
        <div className="w-12 h-12 rounded-full bg-gray-800 shadow-md flex items-center justify-center">
          <svg xmlns="http://www.w3.org/2000/svg" className="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </div>
      </div>
      {profileOpen && (
  <div className="absolute top-20 left-4 bg-gray-900 text-white p-4 rounded-xl shadow-lg w-56 z-20">
    
    <div className="text-sm mb-2">Display Name</div>

    <input
      className="w-full p-2 rounded text-black mb-3"
      value={displayName}
      onChange={(e) => setDisplayName(e.target.value)}
      placeholder="Enter name"
    />

    <button
      className="bg-blue-500 w-full py-2 rounded mb-2"
      onClick={async () => {
        await fetch(`${import.meta.env.VITE_API_URL}/api/users/me`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({ displayName })
        });
      }}
    >
      Save
    </button>

    <button
      onClick={logout}
      className="bg-red-500 w-full py-2 rounded"
    >
      Logout
    </button>

  </div>
)}

      {/* FRIEND LIST */}
      <div className="absolute bottom-6 left-0 right-0 flex justify-center z-10">
        <div className="bg-white/80 backdrop-blur-md px-4 py-3 rounded-full flex gap-4 shadow-lg">
          {friends.map(friend => (
            <div
            key={friend._id}
            onClick={() => {
              const pos = friendPositionsRef.current.get(friend._id);
              if (pos && mapRef.current) {
                mapRef.current.easeTo({
                  center: pos,
                  zoom: 16,
                  duration: 800
                });
              }
            }}
            className="w-10 h-10 rounded-full bg-gray-400 border-2 border-white cursor-pointer"
            title={friend.displayName || "Friend"}
          />
          ))}
        </div>
      </div>
    </div>
  );
}