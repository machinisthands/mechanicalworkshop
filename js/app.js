/* Images: retry a failed load up to 3 times (slow or patchy mobile data) */
(function(){function retry(t){var n=+(t.getAttribute('data-retry')||0);if(n>=3)return;t.setAttribute('data-retry',n+1);var s=(t.currentSrc||t.src||'').replace(/[?&]r=\d+$/,'');if(!s)return;setTimeout(function(){t.removeAttribute('srcset');var p=t.parentNode;if(p&&p.tagName==='PICTURE')[].slice.call(p.querySelectorAll('source')).forEach(function(x){p.removeChild(x)});t.src=s+(s.indexOf('?')<0?'?':'&')+'r='+(n+1)},700*(n+1))}document.addEventListener('error',function(e){if(e.target&&e.target.tagName==='IMG')retry(e.target)},true);function sweep(){[].forEach.call(document.images,function(i){if(i.complete&&!i.naturalWidth&&(i.currentSrc||i.getAttribute('src'))&&!i.getAttribute('data-retry'))retry(i)})}sweep();if(document.readyState!=='complete')window.addEventListener('load',sweep)})();
/* Images and 3D views: no "Save image" menu or drag-out */
document.addEventListener('contextmenu',function(e){if(e.target.closest&&e.target.closest('img,picture,canvas,svg image,.banner,.drawing,.a3'))e.preventDefault()});document.addEventListener('dragstart',function(e){if(e.target.tagName==='IMG'||e.target.tagName==='CANVAS')e.preventDefault()});
/* Mechanical Workshop – app.js: menu, banner slideshow, ads, lazy 3D viewer */
(function () {
  "use strict";
  var jsBase = (document.currentScript && document.currentScript.src || "").replace(/[^/]*$/, "");

  /* ---------- Menu ---------- */
  var btn = document.querySelector(".menu-btn");
  var menu = document.getElementById("menu");
  if (btn && menu) {
    var setOpen = function (open) {
      btn.setAttribute("aria-expanded", String(open));
      menu.hidden = !open;
    };
    btn.addEventListener("click", function (e) {
      e.stopPropagation();
      setOpen(menu.hidden);
    });
    document.addEventListener("click", function (e) {
      if (!menu.hidden && !menu.contains(e.target)) setOpen(false);
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !menu.hidden) { setOpen(false); btn.focus(); }
    });
  }

  /* ---------- Header line = reading progress (0.04 at the top, 1 at the end of the page) ---------- */
  var root = document.documentElement, ticking = false;
  var setScroll = function () {
    var max = root.scrollHeight - window.innerHeight;
    root.style.setProperty("--scroll", max > 0 ? Math.max(0.04, Math.min(1, window.scrollY / max)).toFixed(4) : "1");
    ticking = false;
  };
  window.addEventListener("scroll", function () { if (!ticking) { ticking = true; requestAnimationFrame(setScroll); } }, { passive: true });
  window.addEventListener("resize", setScroll);
  setScroll();

  /* ---------- Banner slideshow ---------- */
  var slides = document.querySelectorAll(".banner img");
  var dots = document.querySelectorAll(".banner .dot");
  if (slides.length > 1) {
    var current = 0, timer = null;
    var show = function (n) {
      slides[current].classList.remove("on");
      if (dots[current]) dots[current].setAttribute("aria-current", "false");
      current = (n + slides.length) % slides.length;
      slides[current].classList.add("on");
      if (dots[current]) dots[current].setAttribute("aria-current", "true");
    };
    // runs only while the banner is on screen and the tab is visible
    var onScreen = true;
    var start = function () {
      clearInterval(timer); timer = null;
      if (onScreen && !document.hidden) timer = setInterval(function () { show(current + 1); }, 3000);
    };
    Array.prototype.forEach.call(dots, function (dot, i) {
      dot.addEventListener("click", function () { show(i); start(); });
    });
    document.addEventListener("visibilitychange", start);
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) {
        onScreen = entries[0].isIntersecting; start();
      }).observe(document.querySelector(".banner"));
    }
    start();
  }

  /* ---------- Google AdSense ----------
     Create the ad units in AdSense (Ads > By ad unit > Display ads, "Responsive")
     and paste each data-ad-slot number below. Empty slot = that ad space is removed. */
  var ADS = {
    client: "ca-pub-7727895345119500",
    // Student site: ask Google for its under-18 ("teen") ad treatment on every request.
    // 0 = none, 1 = child, 2 = teen. Content blocking itself is set in AdSense > Brand safety.
    ageTreatment: "2",
    slots: {
      article: "1281073793",   // job pages: between content sections
      end: "6888623694",       // job pages: after Resources
      home: "7710750771"       // home page: after the job cards
    }
  };
  var preview = document.documentElement.hasAttribute("data-ad-preview");
  Array.prototype.forEach.call(document.querySelectorAll(".ad[data-ad]"), function (box) {
    var slot = ADS.slots[box.getAttribute("data-ad")];
    if (preview) { box.classList.add("ad-preview"); return; }
    if (!slot) { box.remove(); return; }
    var ins = document.createElement("ins");
    ins.className = "adsbygoogle";
    ins.style.display = "block";
    ins.setAttribute("data-ad-client", ADS.client);
    ins.setAttribute("data-ad-slot", slot);
    ins.setAttribute("data-ad-format", "auto");
    ins.setAttribute("data-full-width-responsive", "true");
    ins.setAttribute("data-tag-for-age-treatment", ADS.ageTreatment);
    box.appendChild(ins);
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) { box.remove(); }
    // Ad blocked or script failed: no status and no ad frame after 8 s -> remove the empty space
    setTimeout(function () {
      if (!ins.getAttribute("data-ad-status") && !ins.querySelector("iframe")) box.remove();
    }, 8000);
  });

  /* ---------- Pneumatics lab (iframe): Three.js (~1 MB) loads only when the lab comes near the screen ---------- */
  var labBox = document.getElementById("lab-box");
  var lab = document.getElementById("lab");
  var labSrc = lab && lab.getAttribute("data-src");
  if (labBox && labSrc) {
    var loadLab = function () { if (!lab.getAttribute("src")) lab.setAttribute("src", labSrc); };
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (en) { if (en[0].isIntersecting) { loadLab(); io.disconnect(); } }, { rootMargin: "800px 0px" });
      io.observe(labBox);
    } else loadLab();
  }

  /* ---------- Circuit diagram (iframe): follows the height of its content ---------- */
  var c2d = document.getElementById("c2d");
  if (c2d) {
    window.addEventListener("message", function (e) {
      if (e.source === c2d.contentWindow && e.origin === location.origin && e.data && e.data.type === "c2d-height" && e.data.h > 200) c2d.style.height = Math.ceil(e.data.h) + "px";
    });
  }

  /* ---------- 3D viewer: load Three.js only when the model scrolls near ---------- */
  var scene = document.getElementById("viewer");
  if (!scene) return;

  var scripts = ["vendor/three-bundle.min.js", "viewer.js"].map(function (f) { return jsBase + f; });

  function loadSequential(list, done, fail) {
    if (!list.length) return done();
    var s = document.createElement("script");
    s.src = list[0];
    s.onload = function () { loadSequential(list.slice(1), done, fail); };
    s.onerror = fail;
    document.head.appendChild(s);
  }

  var started = false;
  function boot() {
    if (started) return;
    started = true;
    var msg = document.getElementById("viewer-msg");
    loadSequential(scripts, function () {
      if (window.initViewer) window.initViewer(jsBase);
    }, function () {
      if (msg) msg.textContent = "3D viewer could not be loaded.";
      var st = document.getElementById("viewer-status");
      if (st) st.classList.add("error");
    });
  }

  // Start after the page itself has finished loading (keeps the first paint fast),
  // and only once the 3D area is close to the screen.
  function whenIdle(fn) {
    var go = function () { (window.requestIdleCallback || function (f) { setTimeout(f, 200); })(fn, { timeout: 2000 }); };
    if (document.readyState === "complete") go(); else window.addEventListener("load", go);
  }
  whenIdle(function () {
    if (!("IntersectionObserver" in window)) return boot();
    var io = new IntersectionObserver(function (entries) {
      if (entries[0].isIntersecting) { io.disconnect(); boot(); }
    }, { rootMargin: "400px 0px" });
    io.observe(scene);
  });
})();
