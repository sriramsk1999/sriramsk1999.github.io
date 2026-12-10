(function () {
  "use strict";

  var quotes = [
    ["Ah, but a man's reach should exceed his grasp, <br>Or what's a heaven for?", "Robert Browning, “Andrea del Sarto”"],
    ["The most important step a man can take. It's not the first one, is it? It's the next one. Always the next step, Dalinar.", "Dalinar Kholin, <em>Oathbringer</em>"],
    ["It matters not how strait the gate, <br>How charged with punishments the scroll, <br>I am the master of my fate,<br>I am the captain of my soul.", "William Ernest Henley, “Invictus”"],
    ["Do not go gentle into that good night. <br>Rage, rage against the dying of the light.", "Dylan Thomas, “Do not go gentle into that good night”"],
    ["The struggle itself toward the heights is enough to fill a man's heart. One must imagine Sisyphus happy.", "Albert Camus, <em>The Myth of Sisyphus</em>"],
    ["कर्मण्येवाधिकारस्ते मा फलेषु कदाचन। <br>मा कर्मफलहेतुर्भूर्मा ते सङ्गोऽस्त्वकर्मणि॥ २-४७<br><br> You have the right to work only but never to its fruits. <br> Let not the fruits of action be your motive, nor let your attachment be to inaction.", "Bhagavad Gita 2.47"],
    ["<a href='https://www.sefaria.org/sheets/49421.9?lang=bi&with=all&lang2=en'>This too shall pass</a>", "Jewish folklore, King Solomon's ring"],
    ["Talent is something you make bloom, instinct is something you polish.", "Oikawa Tōru, <em>Haikyū!!</em>"],
    ["We work in the dark—we do what we can—we give what we have. Our doubt is our passion, and our passion is our task. The rest is the madness of art.", "Henry James, “The Middle Years”"],
    ["In fearful day, in raging night, <br>With strong hearts full, our souls ignite, <br>When all seems lost in the War of Light, <br>Look to the stars, for hope burns bright!", "Blue Lantern Oath"],
    ["If I am not for myself, who will be for me? <br>And if I am only for myself, what am I? <br>And if not now, when?", "Hillel the Elder, Pirkei Avot 1:14"],
    ["There, peeping among the cloud-wrack above a dark tor high up in the mountains, Sam saw a white star twinkle for a while. The beauty of it smote his heart, as he looked up out of the forsaken land, and hope returned to him. For like a shaft, clear and cold, the thought pierced him that in the end the Shadow was only a small and passing thing: there was light and high beauty for ever beyond its reach.", "J.R.R. Tolkien, <em>The Return of the King</em>"],
    [parallel("es",
      "Caminante, son tus huellas<br>el camino, y nada más;<br>caminante, no hay camino:<br>se hace camino al andar.<br>Al andar se hace camino,<br>y al volver la vista atrás<br>se ve la senda que nunca<br>se ha de volver a pisar.<br>Caminante, no hay camino,<br>sino estelas en la mar.",
      "Wayfarer, your footprints<br>are the way, and nothing more;<br>wayfarer, there is no way:<br>the way is made by walking.<br>By walking the way is made,<br>and turning to look back<br>you see the path that never<br>will be trodden again.<br>Wayfarer, there is no way,<br>only wakes upon the sea."),
      "Antonio Machado, “Proverbios y cantares” XXIX"]
  ];

  // A line-for-line translated poem: original and translation as two columns
  // where the box has room, translation alone where it doesn't (see
  // .quote-box__parallel). Both must have the same number of <br>-separated lines.
  function parallel(lang, original, translation) {
    return '<div class="quote-box__parallel">' +
      '<div class="quote-box__original" lang="' + lang + '">' + original + "</div>" +
      "<div>" + translation + "</div>" +
      "</div>";
  }

  function init() {
    var container = document.getElementById("quote-widget");
    if (!container) return;

    var lastIndex = -1;

    function pickIndex() {
      if (quotes.length === 1) return 0;
      var i;
      do { i = Math.floor(Math.random() * quotes.length); } while (i === lastIndex);
      return i;
    }

    var REFRESH_ICON =
      '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">' +
      '<path fill="currentColor" d="M17.65 6.35C16.2 4.9 14.21 4 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08c-.82 2.33-3.04 4-5.65 4-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z"/>' +
      "</svg>";

    function render(index) {
      lastIndex = index;
      var quote = quotes[index];
      container.innerHTML =
        '<div class="quote-box">' +
          '<button type="button" class="quote-box__refresh" aria-label="Show another quote" title="Show another quote">' + REFRESH_ICON + "</button>" +
          '<blockquote class="quote-box__text">' + quote[0] + "</blockquote>" +
          '<cite class="quote-box__author">' + quote[1] + "</cite>" +
        "</div>";
      container.querySelector(".quote-box__refresh").addEventListener("click", function () {
        render(pickIndex());
      });
      if (window.GW_popovers) window.GW_popovers.bindWithin(container);
    }

    render(pickIndex());
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
