export const avitoPixelBootstrap = `
  var _apxl = window._apxl || (window._apxl = []);
  _apxl.push({ id: 5169710, start: Date.now() });
  _apxl.q = _apxl.q || [];
  _apxl.sendEvent = _apxl.sendEvent || function (args) {
    _apxl.q.push([args, location.href, Date.now()]);
  };
  if (!document.getElementById('apxl-code')) {
    var tag = document.createElement('script');
    tag.id = 'apxl-code';
    tag.async = true;
    tag.src = 'https://ac.avito.ru/tag.js';
    document.head.appendChild(tag);
  }
`

type AvitoFormGoal = { type: 'reachGoal'; id: number; goalName: string }

declare global {
  interface Window {
    _apxl?: { sendEvent?: (event: AvitoFormGoal) => void }
  }
}

const trackedLeads = new Set<string>()

export function trackAvitoFormSuccess(leadId: string): void {
  try {
    if (typeof window === 'undefined' || trackedLeads.has(leadId)) return
    const pixel = window._apxl
    if (!pixel?.sendEvent) return
    pixel.sendEvent({ type: 'reachGoal', id: 4660874, goalName: 'GOAL_FORM' })
    trackedLeads.add(leadId)
  } catch {
    // A pixel failure must not change the result of an accepted submission.
  }
}
