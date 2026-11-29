import { useEffect, useRef } from "react";

// Calls `loadMore` while the end-of-list marker is near the visible part of its scrolling area: on scroll, on resize,
// and right after each render (so a short list keeps loading until the area is full). Scroll events on the scrolling
// parent are used instead of IntersectionObserver, which stayed silent when the marker never left the screen.
export default function useLoadMore(markerRef, canLoad, loadMore, version) {
  const loadRef = useRef(loadMore);
  loadRef.current = loadMore;

  useEffect(() => {
    const marker = markerRef.current;
    if (!marker || !canLoad) return;
    let scroller = marker.parentElement;
    while (scroller && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
    const check = () => {
      if (!markerRef.current) return;
      const markerTop = markerRef.current.getBoundingClientRect().top;
      const areaBottom = scroller ? scroller.getBoundingClientRect().bottom : window.innerHeight;
      if (markerTop < areaBottom + 300) loadRef.current();
    };
    const target = scroller || window;
    target.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check);
    const first = setTimeout(check, 60);
    return () => {
      clearTimeout(first);
      target.removeEventListener("scroll", check);
      window.removeEventListener("resize", check);
    };
  }, [markerRef, canLoad, version]);
}
