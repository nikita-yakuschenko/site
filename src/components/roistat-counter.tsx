import { roistatScriptIdForRegion } from '../lib/roistat-region'
import type { TrafficRegion } from '../lib/region-traffic'

/** Сценарии Roistat 301529: «Подмена НН» / «Подмена МСК» выбираются по домену. */
export function RoistatCounter({ projectId, region }: { projectId: string; region: TrafficRegion }) {
  if (!/^[a-zA-Z0-9]{8,64}$/.test(projectId)) return null
  // Первый заход на msk.avgst.ru идёт без cookie региона, поэтому сценарий
  // берём из того же признака, что и телефон: иначе подмена включалась бы
  // только со второго захода.
  const scriptId = roistatScriptIdForRegion(region)
  const code = `(function(w, d, s, h, id) {
    if (w.roistatProjectId) return;
    var scriptId = ${JSON.stringify(scriptId)};
    if (scriptId) w.roistatCalltrackingScripts = [scriptId];
    w.roistatProjectId = id; w.roistatHost = h;
    var previousModule = w.onRoistatModuleLoaded;
    w.onRoistatModuleLoaded = function() {
      if (typeof previousModule === 'function') previousModule();
      if (w.roistat && typeof w.roistat.setCallTrackingManualMode === 'function') {
        w.roistat.setCallTrackingManualMode();
      }
    };
    var previous = w.onRoistatAllModulesLoaded;
    w.onRoistatAllModulesLoaded = function() {
      if (typeof previous === 'function') previous();
      if (w.roistat && typeof w.roistat.setCallTrackingManualMode === 'function') {
        w.roistat.setCallTrackingManualMode();
      }
      var notify = function() { w.dispatchEvent(new Event('avgst:roistat-phone')); };
      w.roistat.registerOnCalltrackingPhoneReceivedCallback(notify);
      if (typeof w.roistatCallTrackingRefresh === 'function') w.roistatCallTrackingRefresh();
      notify();
    };
    var p = d.location.protocol == "https:" ? "https://" : "http://";
    var u = /^.*roistat_visit=[^;]+(.*)?$/.test(d.cookie) ? "/dist/module.js" : "/api/site/1.0/"+id+"/init?referrer="+encodeURIComponent(d.location.href);
    var js = d.createElement(s); js.charset="UTF-8"; js.async = 1; js.src = p+h+u;
    var js2 = d.getElementsByTagName(s)[0]; js2.parentNode.insertBefore(js, js2);
  })(window, document, 'script', 'cloud.roistat.com', ${JSON.stringify(projectId)});`
  return <script id="roistat-counter" dangerouslySetInnerHTML={{ __html: code }} />
}
