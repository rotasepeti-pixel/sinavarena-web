// AÖF bölümleri sayfasında bölüm / ders araması (Türkçe büyük-küçük harfe duyarsız).
(function () {
  var input = document.getElementById('bolum-ara');
  if (!input) return;
  var satirlar = Array.prototype.slice.call(document.querySelectorAll('.aranir li'));
  var sonuc = document.getElementById('ara-sonuc');
  input.addEventListener('input', function () {
    var q = input.value.trim().toLocaleLowerCase('tr');
    var n = 0;
    satirlar.forEach(function (li) {
      var uygun = !q || li.getAttribute('data-ara').indexOf(q) !== -1;
      li.hidden = !uygun;
      if (uygun) n++;
    });
    document.querySelectorAll('.aranir').forEach(function (ul) {
      var bos = !ul.querySelector('li:not([hidden])');
      ul.hidden = bos;
      ul.previousElementSibling.hidden = bos;
    });
    sonuc.textContent = q ? (n ? n + ' bölüm bulundu' : 'Sonuç yok. Ders kodunu ya da bölüm adını farklı yazmayı dene.') : '';
  });
})();

// Üst menü: bir grup açılınca diğerleri kapanır; dışarı tıklayınca ya da Esc'e basınca hepsi kapanır.
(function () {
  var gruplar = Array.prototype.slice.call(document.querySelectorAll('.acilir, .mobil-menu'));
  gruplar.forEach(function (d) {
    d.addEventListener('toggle', function () {
      if (d.open) gruplar.forEach(function (o) { if (o !== d) o.open = false; });
    });
  });
  document.addEventListener('click', function (e) {
    gruplar.forEach(function (d) { if (d.open && !d.contains(e.target)) d.open = false; });
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') gruplar.forEach(function (d) { d.open = false; });
  });
})();

// 12-07 Vitrin: oklar bir sayfa (görünen kart sayısı kadar) kaydırır; noktalar konumu gösterir.
(function () {
  Array.prototype.forEach.call(document.querySelectorAll('.vitrin'), function (v) {
    var liste = v.querySelector('.vitrin-liste');
    var onceki = v.querySelector('.onceki');
    var sonraki = v.querySelector('.sonraki');
    var noktalar = v.querySelectorAll('.vitrin-noktalar span');
    var kartlar = v.querySelectorAll('.vitrin-kart');
    if (!liste || !onceki || !sonraki || !kartlar.length) return;
    function adim() { return kartlar.length > 1 ? kartlar[1].offsetLeft - kartlar[0].offsetLeft : liste.clientWidth; }
    function sayfa() { return Math.max(1, Math.round(liste.clientWidth / adim())); }
    function guncelle() {
      onceki.disabled = liste.scrollLeft < 8;
      sonraki.disabled = liste.scrollLeft + liste.clientWidth >= liste.scrollWidth - 8;
      var ilk = Math.round(liste.scrollLeft / adim()), n = sayfa();
      Array.prototype.forEach.call(noktalar, function (d, i) { d.classList.toggle('aktif', i >= ilk && i < ilk + n); });
    }
    onceki.hidden = sonraki.hidden = false;
    onceki.addEventListener('click', function () { liste.scrollBy({ left: -adim() * sayfa() }); });
    sonraki.addEventListener('click', function () { liste.scrollBy({ left: adim() * sayfa() }); });
    liste.addEventListener('scroll', guncelle, { passive: true });
    window.addEventListener('resize', guncelle);
    guncelle();
  });
})();

// 12-07 Nasıl kullanılır turu: ekran ve anlatım kendiliğinden ilerler; adıma dokununca oraya geçer.
// Fare üstündeyken, sekme gizliyken ya da "Durdur"a basılınca bekler. Hareket azaltmada geçişler sade, ilerleme sürer.
(function () {
  Array.prototype.forEach.call(document.querySelectorAll('.tur-govde'), function (g) {
    var ekranlar = g.querySelectorAll('.tur-ekran');
    var metinler = g.querySelectorAll('.tur-metin');
    var cubuklar = g.querySelectorAll('.tur-cubuk span');
    var dugmeler = g.querySelectorAll('.tur-adimlar button');
    var dur = g.querySelector('.tur-dur');
    var n = ekranlar.length;
    if (!n) return;
    var sure = parseInt(g.getAttribute('data-sure'), 10) || 5000;
    var simdi = 0, zaman = null, kalan = sure, basladi = 0, elleDurdu = false, ustunde = false;
    g.style.setProperty('--sure', sure / 1000 + 's');
    function goster(i) {
      simdi = (i + n) % n;
      for (var k = 0; k < n; k++) {
        ekranlar[k].classList.toggle('aktif', k === simdi);
        if (k === simdi) { ekranlar[k].loading = 'eager'; }
        metinler[k].hidden = k !== simdi;
        metinler[k].classList.toggle('aktif', k === simdi);
        cubuklar[k].classList.remove('aktif');
        cubuklar[k].classList.toggle('bitti', k < simdi);
        if (dugmeler[k]) { if (k === simdi) dugmeler[k].setAttribute('aria-current', 'step'); else dugmeler[k].removeAttribute('aria-current'); }
      }
      void cubuklar[simdi].offsetWidth; // çubuk animasyonunu baştan başlat
      cubuklar[simdi].classList.add('aktif');
      // Sonraki ekranı önceden yükle
      if (ekranlar[(simdi + 1) % n]) ekranlar[(simdi + 1) % n].loading = 'eager';
      kalan = sure;
      planla();
    }
    function durdu() { return elleDurdu || ustunde || document.hidden; }
    function planla() {
      clearTimeout(zaman);
      g.classList.toggle('durdu', durdu());
      if (durdu()) return;
      basladi = Date.now();
      zaman = setTimeout(function () { goster(simdi + 1); }, kalan);
    }
    function bekle() { if (!durdu()) { clearTimeout(zaman); kalan = Math.max(0, kalan - (Date.now() - basladi)); } }
    g.addEventListener('mouseenter', function () { bekle(); ustunde = true; planla(); });
    g.addEventListener('mouseleave', function () { ustunde = false; planla(); });
    document.addEventListener('visibilitychange', function () { if (document.hidden) { bekle(); } planla(); });
    Array.prototype.forEach.call(dugmeler, function (d) {
      d.addEventListener('click', function () { goster(parseInt(d.getAttribute('data-i'), 10)); });
    });
    if (dur) {
      function durYaz() { dur.textContent = elleDurdu ? 'Oynat' : 'Durdur'; dur.setAttribute('aria-pressed', elleDurdu ? 'true' : 'false'); }
      dur.addEventListener('click', function () { if (!elleDurdu) bekle(); elleDurdu = !elleDurdu; durYaz(); planla(); });
      durYaz();
    }
    // Kaydırarak (telefonda parmakla) adım değiştir
    var x0 = null;
    g.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    g.addEventListener('touchend', function (e) {
      if (x0 === null) return;
      var dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 45) goster(simdi + (dx < 0 ? 1 : -1));
    }, { passive: true });
    goster(0);
  });
})();
