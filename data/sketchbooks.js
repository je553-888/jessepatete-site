/* ==========================================================
   Sketchbooks: the pages for js/sketchbook.js.
   Each spread is one photo of two facing pages; the flipbook
   shows its left half on one page and its right half on the next.
   Images live in /images/sketchbooks/<book>/.
   ========================================================== */
(function () {
  function spreads(photos) {
    return photos.map(function (p, i) {
      var n = i + 1;
      return { src: (n < 10 ? "0" : "") + n + ".webp", photo: "IMG_" + p };
    });
  }
  function range(a, b) {
    var r = [];
    for (var i = a; i <= b; i++) r.push(("000" + i).slice(-4));
    return r;
  }

  window.SKETCHBOOKS = [
    {
      id: "book-1",
      title: "Volume 01",
      cover: "cover.webp",
      coverPhoto: "IMG_0036",
      ratio: 1.5003,          // width / height of one spread
      back: "back.webp",       // back cover (the front's texture, without stickers)
      spreads: spreads(range(37, 86))
    },
    {
      id: "book-2",
      title: "Volume 02",
      cover: "cover.webp",
      coverPhoto: "IMG_0128",
      ratio: 1.4784,
      back: "back.webp",
      spreads: spreads(range(87, 126).concat(range(129, 136)))
    },
    {
      id: "book-3",
      title: "Volume 03",
      pad: true,              // a top-bound spiral pad: single landscape pages
      cover: "cover.webp",
      back: "back.webp",
      ratio: 1.4697,          // width / height of one page
      // up: turn the page this many degrees in the zoom view
      // (drawings made with the pad held sideways)
      spreads: [
        { src: "01.webp", photo: "PateteProj1.2" },
        { src: "02.webp", photo: "PateteProj1.5" },
        { src: "03.webp", photo: "PateteProj1.5b", up: 90 },
        { src: "04.webp", photo: "PateteProj1.6" },
        { src: "05.webp", photo: "PateteProj1.7", up: -90 },
        { src: "06.webp", photo: "PateteProj1.7b", up: -90 },
        { src: "07.webp", photo: "PateteProj1.8", up: 90 },
        { src: "08.webp", photo: "PateteProj1.10" },
        { src: "09.webp", photo: "PateteProj1.19" },
        { src: "10.webp", photo: "PateteProj3.0" },
        { src: "11.webp", photo: "PateteProj3.1" },
        { src: "12.webp", photo: "PateteProj3.2" },
        { src: "13.webp", photo: "PateteProj3.3" },
        { src: "14.webp", photo: "PateteProj3.5" },
        { src: "15.webp", photo: "PateteProj3.6" },
        { src: "16.webp", photo: "PateteProj3.7" },
        { src: "17.webp", photo: "PateteProj3.9" },
        { src: "18.webp", photo: "PateteProj3.10" },
        { src: "19.webp", photo: "PateteProj4.0" },
        { src: "20.webp", photo: "PateteProj4.2" },
        { src: "21.webp", photo: "PateteProj4.10" },
        { src: "22.webp", photo: "PateteProj4.11" }
      ]
    }
  ];
})();
