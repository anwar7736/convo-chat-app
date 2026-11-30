import { useEffect, useRef } from "react";

// history.back() is asynchronous; anything that must push a new entry right after a dialog/tab layer is
// dropped has to wait until that traversal has finished, or the new entry gets popped instead.
export function dropHistoryEntry() {
  window.__convoIgnoreNextPop = true;
  window.__convoIgnoreAt = Date.now();
  window.__convoBackCount = (window.__convoBackCount || 0) + 1; // several drops can be on their way at once
  window.__convoBackPending = true;
  let settled = false;
  const settle = (timedOut) => {
    if (settled) return;
    settled = true;
    window.removeEventListener("popstate", onPop);
    window.__convoBackCount = Math.max(0, (window.__convoBackCount || 1) - 1);
    window.__convoBackPending = window.__convoBackCount > 0;
    // no popstate ever came: the "ignore" must not stay behind to swallow a real Back press later
    if (timedOut === true && !window.__convoBackPending) window.__convoIgnoreNextPop = false;
    if (!window.__convoBackPending) (window.__convoAfterBack || []).splice(0).forEach((fn) => fn());
  };
  const onPop = () => settle(false);
  window.addEventListener("popstate", onPop);
  window.history.back();
  // if no popstate ever arrives, do not block later pushes forever
  setTimeout(() => settle(true), 500);
}

// An "ignore" left by dropHistoryEntry counts only briefly and only once: the popstate of that history.back().
export function consumeIgnoredPop() {
  if (!window.__convoIgnoreNextPop) return false;
  window.__convoIgnoreNextPop = false;
  return Date.now() - (window.__convoIgnoreAt || 0) < 800;
}

export function afterHistorySettles(fn) {
  if (!window.__convoBackPending) { fn(); return () => {}; }
  const queue = (window.__convoAfterBack ||= []);
  queue.push(fn);
  return () => {
    const at = queue.indexOf(fn);
    if (at >= 0) queue.splice(at, 1);
  };
}

// While a dialog is open, the phone's Back button closes it (the top-most one, if several are open) instead of
// leaving the chat or asking to close the app. Closing a dialog another way removes its history entry.
export default function useBackToClose(isOpen, onClose) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!isOpen || typeof window === "undefined") return;
    const stack = (window.__convoDialogStack ||= []);
    const me = {};
    stack.push(me);
    const depth = stack.length;
    window.__convoModalDepth = depth;
    // wait for any history.back() still on its way (a layer closed a moment ago), or it would pop this new entry
    let pushed = false;
    let cancelled = false;
    const cancelWait = afterHistorySettles(() => {
      if (cancelled) return;
      pushed = true;
      window.history.pushState({ ...(window.history.state || {}), dialogDepth: depth }, "", window.location.href);
    });
    const onPop = () => {
      // a Back that only removes another layer's history entry (a call screen or dialog closing above this one) is
      // not a press of the Back button: it must not close this layer too
      if (window.__convoBackPending) return;
      if (stack[stack.length - 1] === me) closeRef.current?.();
    };
    window.addEventListener("popstate", onPop);
    return () => {
      cancelled = true;
      cancelWait();
      window.removeEventListener("popstate", onPop);
      const at = stack.indexOf(me);
      if (at >= 0) stack.splice(at, 1);
      window.__convoModalDepth = stack.length;
      // closed with a button (or after saving): drop our own history entry without the app reacting to it
      if (pushed && window.history.state?.dialogDepth === depth) dropHistoryEntry();
    };
  }, [isOpen]);
}
