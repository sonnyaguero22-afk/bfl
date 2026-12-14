// The league flag beside the name, and its emblem as the tab icon
(() => { const el = document.getElementById("brandlogo"); if (el) el.innerHTML = leagueLogo();
  const ic = document.createElement("link"); ic.rel = "icon"; ic.type = "image/svg+xml";
  ic.href = "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-62 -62 124 124">${lgEmblem(0, 0, 1)}</svg>`); document.head.appendChild(ic); })();
tint(); parseHash(); render();
