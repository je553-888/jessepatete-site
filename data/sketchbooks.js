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
      title: "Sketchbook 01",
      cover: "cover.webp",
      coverPhoto: "IMG_0036",
      ratio: 1.5003,          // width / height of one spread
      back: "back.webp",       // back cover (the front's texture, without stickers)
      spreads: spreads(range(37, 86))
    },
    {
      id: "book-2",
      title: "Sketchbook 02",
      cover: "cover.webp",
      coverPhoto: "IMG_0128",
      ratio: 1.4784,
      back: "back.webp",
      spreads: spreads(range(87, 126).concat(range(129, 136)))
    }
  ];
})();
