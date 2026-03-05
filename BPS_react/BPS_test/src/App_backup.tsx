

import { useState, useEffect, useRef } from "react";
import { io, Socket } from "socket.io-client";
import "maplibre-gl/dist/maplibre-gl.css";

import maplibregl from "maplibre-gl";

type FriendLocation = {
  userId: string;
  lat: number;
  lng: number;
};

export default function App() {
  const [email, setEmail] = useState<string>("userA@mail.com");
  const [password, setPassword] = useState<string>("password");
  const [token, setToken] = useState<string | null>(null);
  const [socket, setSocket] = useState<Socket | null>(null);
  // const [coords, setCoords] = useState<{ lat: number | null; lng: number | null }>({ lat: null, lng: null });
  const markersRef = useRef<Map<string, maplibregl.Marker>>(new Map());
  const selfMarkerRef = useRef<maplibregl.Marker | null>(null);

  
  const mapContainer = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerRef = useRef<maplibregl.Marker | null>(null);

  const login = async () => {
    const res = await fetch(`${import.meta.env.VITE_API_URL}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password })
    });

    const data = await res.json();
    setToken(data.accessToken);
  };

  useEffect(() => {
    if (!token) return;
  
    const s = io(`${import.meta.env.VITE_API_URL}`, {
      autoConnect: false,
      auth: { token },
      transports: ["websocket"]
    });
  
    s.connect();
  
    let watchId: number | null = null;

    s.on("connect", () => {
      console.log("socket connected");
      s.emit("map:join");

      if ("geolocation" in navigator) {
        watchId = navigator.geolocation.watchPosition(
          (pos) => {
            const { latitude, longitude, accuracy } = pos.coords;

            const lngLat: [number, number] = [longitude, latitude];

            if (mapRef.current) {
              if (!selfMarkerRef.current) {
                const el = document.createElement("div");
                el.style.width = "14px";
                el.style.height = "14px";
                el.style.backgroundColor = "#3B82F6";
                el.style.borderRadius = "50%";
                el.style.border = "3px solid white";

                selfMarkerRef.current = new maplibregl.Marker(el)
                  .setLngLat(lngLat)
                  .addTo(mapRef.current);
              } else {
                selfMarkerRef.current.setLngLat(lngLat);
              }

              mapRef.current.easeTo({
                center: lngLat,
                duration: 800
              });
            }
            s.emit("location:update", {
              lat: latitude,
              lng: longitude,
              accuracy,
              timestamp: Date.now()
            });
          },
          (err) => {
            console.log("GPS error:", err.message);
          },
          {
            enableHighAccuracy: true,
            maximumAge: 5000,
            timeout: 10000
          }
        );

        
      }
    });
  
    s.on("connect_error", (err) => {
      console.log("CONNECT ERROR:", err.message);
    });
  
    s.on("friends:locations", (list: FriendLocation[]) => {
      if (!mapRef.current) return;
    
      list.forEach(friend => {
        const lngLat: [number, number] = [friend.lng, friend.lat];
    
        if (!markersRef.current.has(friend.userId)) {
          const marker = new maplibregl.Marker()
            .setLngLat(lngLat)
            .addTo(mapRef.current!);
    
          markersRef.current.set(friend.userId, marker);
        }
      });
    });
    
    
    s.on("friend:moved", (data: FriendLocation) => {
      if (!mapRef.current) return;
    
      const lngLat: [number, number] = [data.lng, data.lat];
    
      const existingMarker = markersRef.current.get(data.userId);
    
      if (existingMarker) {
        existingMarker.setLngLat(lngLat);
      } else {
        const marker = new maplibregl.Marker()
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
    
    
    
  
    setSocket(s);
  
    return () => {
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
      s.disconnect();
    };
      
  }, [token]);
  
  useEffect(() => {
    if (!token) return;                 // wait until logged in
    if (!mapContainer.current) return;  // wait until div exists

    const map = new maplibregl.Map({
      container: mapContainer.current,
      style: {
        version: 8,
        sources: {
          osm: {
            type: "raster",
            tiles: [
              "https://a.tile.openstreetmap.org/{z}/{x}/{y}.png",
              "https://b.tile.openstreetmap.org/{z}/{x}/{y}.png",
              "https://c.tile.openstreetmap.org/{z}/{x}/{y}.png"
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
    
  
    map.addControl(new maplibregl.NavigationControl(), "top-right");
  
    mapRef.current = map;

    return () => {
      map.remove();
    };
  }, [token]);   // 🔥 IMPORTANT
  

  // useEffect(() => {
  //   if (!coords.lat || !coords.lng) return;
  //   if (!mapRef.current) return;
  
  //   const lngLat: [number, number] = [coords.lng, coords.lat];
  
  //   if (!markerRef.current) {
  //     markerRef.current = new maplibregl.Marker()
  //       .setLngLat(lngLat)
  //       .addTo(mapRef.current);
  //   } else {
  //     markerRef.current.setLngLat(lngLat);
  //   }
  //   mapRef.current.flyTo({
  //     center: lngLat,
  //     speed: 0.5,
  //   });
  
  // }, [coords]);
  

  if (!token)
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

  // return (
  //   <div className="min-h-screen flex items-center justify-center bg-gray-900 text-white">
  //     <div className="bg-gray-800 p-6 rounded-2xl shadow text-center">
  //       <h1 className="text-2xl font-bold mb-4">Friend Live Location</h1>
  //       <p className="text-lg">Latitude: {coords.lat ?? "waiting..."}</p>
  //       <p className="text-lg">Longitude: {coords.lng ?? "waiting..."}</p>
  //     </div>
  //   </div>
  // );
  // return (
  //   <div className="h-screen w-screen">
  //     <div ref={mapContainer} className="h-full w-full" />
  //   </div>
  // );
  return (
    <div className="fixed inset-0">
      {/* MAP */}
      <div ref={mapContainer} className="h-full w-full" />
  
      {/* TOP BAR */}
      <div className="absolute top-4 left-4 right-4 flex justify-between items-center z-10">
        
        {/* Profile */}
        <div className="w-12 h-12 rounded-full bg-gray-300 border-2 border-white shadow-md" />
  
        {/* Hamburger */}
        <div className="w-12 h-12 rounded-full bg-white shadow-md flex items-center justify-center text-xl">
          =
        </div>
      </div>
  
      {/* BOTTOM FRIEND LIST */}
      <div className="absolute bottom-6 left-0 right-0 flex justify-center z-10">
        <div className="bg-white/80 backdrop-blur-md px-4 py-3 rounded-full flex gap-4 shadow-lg">
          
          {/* Dummy avatars */}
          <div className="w-10 h-10 rounded-full bg-gray-400" />
          <div className="w-10 h-10 rounded-full bg-gray-400" />
          <div className="w-10 h-10 rounded-full bg-gray-400" />
          <div className="w-10 h-10 rounded-full bg-gray-400" />
          <div className="w-10 h-10 rounded-full bg-gray-400" />
          
        </div>
      </div>
    </div>
  );
  
}
