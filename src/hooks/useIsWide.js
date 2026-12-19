import { useEffect, useState } from "react";

// True where the console lays its faders out vertically. The page is client
// rendered, so the first paint settles on the phone layout and then upgrades.
export default function useIsWide(query = "(min-width: 768px)") {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const media = window.matchMedia(query);
    const sync = () => setWide(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, [query]);
  return wide;
}