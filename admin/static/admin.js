/* クリケア サイト管理画面 — 画面の動き */
(function () {
  "use strict";

  /* ------------------------------------------------------ お知らせ表示 */
  var toastEl = null;
  function toast(message, isError) {
    if (!toastEl) {
      toastEl = document.createElement("div");
      toastEl.className = "toast";
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = message;
    toastEl.classList.toggle("is-error", !!isError);
    toastEl.classList.add("is-show");
    clearTimeout(toastEl._timer);
    toastEl._timer = setTimeout(function () {
      toastEl.classList.remove("is-show");
    }, isError ? 6000 : 2600);
  }
  window.adminToast = toast;

  /* ------------------------------------------------------ 画像選択モーダル */
  var modal = document.getElementById("imgModal");
  var pickGrid = document.getElementById("pickGrid");
  var pickSearch = document.getElementById("pickSearch");
  var pickUpload = document.getElementById("pickUpload");
  var pickIg = document.getElementById("pickIg");
  var pickLib = document.getElementById("pickLib");
  var igSetup = document.getElementById("igSetup");
  var igToken = document.getElementById("igToken");
  var igSave = document.getElementById("igSave");
  var igError = document.getElementById("igError");
  var igMore = document.getElementById("igMore");
  var igMoreBtn = document.getElementById("igMoreBtn");
  var igEnd = document.getElementById("igEnd");
  var igNext = "";
  var allImages = [];
  var onPick = null;

  var allowMulti = false;
  var chosen = [];

  function openPicker(callback, opts) {
    onPick = callback;
    allowMulti = !!(opts && opts.multiple);
    chosen = [];
    modal.classList.add("is-open");
    pickSearch.value = "";
    showLibrary();
  }

  /* ---------------------------------------- 画像ライブラリ表示 */
  function showLibrary() {
    igSetup.hidden = true;
    if (igMore) igMore.hidden = true;
    pickGrid.hidden = false;
    pickSearch.parentNode.hidden = false;
    pickIg.hidden = false;
    pickLib.hidden = true;
    loadImages().then(function () {
      renderPick(pickSearch.value);
      pickSearch.focus();
    });
  }

  /* ---------------------------------------- インスタグラム表示 */
  function showInstagram() {
    igSetup.hidden = true;
    pickGrid.hidden = false;
    pickSearch.parentNode.hidden = true;
    pickIg.hidden = true;
    pickLib.hidden = false;
    if (igMore) igMore.hidden = true;
    pickGrid.innerHTML = '<p style="color:#6e5a47">インスタグラムから読み込んでいます…</p>';
    chosen = [];
    updateChosenBar();

    fetchInstagram("")
      .then(function (d) {
        if (!d.configured) { showIgSetup(""); return; }
        if (d.error) { pickGrid.innerHTML = '<p style="color:#b03a24">' + d.error + "</p>"; return; }
        if (!d.items.length) { pickGrid.innerHTML = '<p style="color:#6e5a47">投稿が見つかりませんでした。</p>'; return; }
        pickGrid.innerHTML = "";
        addInstagram(d.items, d.next);
      })
      .catch(function () {
        pickGrid.innerHTML = '<p style="color:#b03a24">読み込みに失敗しました。</p>';
      });
  }

  function fetchInstagram(after) {
    var url = "/api/instagram/media" + (after ? "?after=" + encodeURIComponent(after) : "");
    return fetch(url).then(function (r) { return r.json(); });
  }

  /* 「もっと前の投稿を見る」：続きを読み込んで、今の一覧の下に足す */
  if (igMoreBtn) {
    igMoreBtn.addEventListener("click", function () {
      if (!igNext) return;
      igMoreBtn.disabled = true;
      igMoreBtn.textContent = "読み込んでいます…";
      fetchInstagram(igNext)
        .then(function (d) {
          igMoreBtn.disabled = false;
          igMoreBtn.textContent = "もっと前の投稿を見る";
          if (d.error || !d.items) { toast(d.error || "読み込めませんでした。", true); return; }
          addInstagram(d.items, d.next);
        })
        .catch(function () {
          igMoreBtn.disabled = false;
          igMoreBtn.textContent = "もっと前の投稿を見る";
          toast("読み込みに失敗しました。", true);
        });
    });
  }

  function importOne(id) {
    return fetch("/api/instagram/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: id })
    }).then(function (r) { return r.json(); });
  }

  function addInstagram(items, next) {
    items.forEach(function (post) {
      var b = document.createElement("button");
      b.type = "button";
      b.innerHTML =
        '<img src="' + post.thumb + '" alt="" loading="lazy">' +
        (post.video ? '<em class="tile-video">動画</em>' : "") +
        "<span>" + (post.date || "") + (post.caption ? "　" + post.caption : "") + "</span>";

      b.addEventListener("click", function () {
        if (allowMulti) {
          var i = chosen.indexOf(post.id);
          if (i >= 0) { chosen.splice(i, 1); b.classList.remove("is-chosen"); }
          else { chosen.push(post.id); b.classList.add("is-chosen"); }
          updateChosenBar();
          return;
        }
        b.disabled = true;
        b.querySelector("span").textContent = "取り込んでいます…";
        importOne(post.id).then(function (d) {
          if (!d.ok) { alert(d.error || "取り込めませんでした"); b.disabled = false; return; }
          allImages = [];
          if (d.fallback) alert("この動画は取り込めなかったため、表紙の画像を入れました。");
          if (onPick) onPick(d.path);
          closePicker();
        });
      });
      pickGrid.appendChild(b);
    });
    igNext = next || "";
    if (igMore) {
      igMore.hidden = false;
      igMoreBtn.hidden = !igNext;
      igEnd.hidden = !!igNext;
    }
    updateChosenBar();
  }

  /* 複数選んだときの確定バー */
  function updateChosenBar() {
    var bar = document.getElementById("chosenBar");
    if (!bar) return;
    bar.hidden = !(allowMulti && chosen.length);
    var n = bar.querySelector("#chosenCount");
    if (n) n.textContent = chosen.length;
  }

  var chosenGo = document.getElementById("chosenGo");
  if (chosenGo) {
    chosenGo.addEventListener("click", function () {
      if (!chosen.length) return;
      chosenGo.disabled = true;
      chosenGo.textContent = "取り込んでいます…";
      var ids = chosen.slice();
      var fell = 0;
      (function next(i, paths) {
        if (i >= ids.length) {
          allImages = [];
          paths.forEach(function (p) { if (onPick) onPick(p); });
          chosenGo.disabled = false;
          chosenGo.innerHTML = '選んだ写真を入れる（<span id="chosenCount">0</span>枚）';
          closePicker();
          if (fell) alert(fell + "件は動画を取り込めなかったため、表紙の画像を入れました。");
          return;
        }
        importOne(ids[i]).then(function (d) {
          if (d.ok) { paths.push(d.path); if (d.fallback) fell++; }
          next(i + 1, paths);
        });
      })(0, []);
    });
  }

  /* ---------------------------------------- カギの登録 */
  function showIgSetup(message) {
    pickGrid.hidden = true;
    if (igMore) igMore.hidden = true;
    igSetup.hidden = false;
    igError.textContent = message || "";
    igToken.value = "";
    igToken.focus();
  }

  if (igSave) {
    igSave.addEventListener("click", function () {
      var v = igToken.value.trim();
      if (!v) { igError.textContent = "カギを貼り付けてください。"; return; }
      igSave.disabled = true;
      igError.textContent = "確認しています…";
      fetch("/api/instagram/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: v })
      })
        .then(function (r) { return r.json(); })
        .then(function (d) {
          igSave.disabled = false;
          igToken.value = "";
          if (!d.ok) { igError.textContent = d.error || "登録できませんでした。"; return; }
          showInstagram();
        });
    });
  }

  if (pickIg) pickIg.addEventListener("click", showInstagram);
  if (pickLib) pickLib.addEventListener("click", showLibrary);
  function closePicker() {
    modal.classList.remove("is-open");
    onPick = null;
  }
  window.openImagePicker = openPicker;

  function loadImages() {
    return fetch("/api/images")
      .then(function (r) { return r.json(); })
      .then(function (data) { allImages = data.images || []; });
  }

  function renderPick(keyword) {
    var list = allImages.filter(function (p) {
      return !keyword || p.toLowerCase().indexOf(keyword.toLowerCase()) >= 0;
    });
    pickGrid.innerHTML = "";
    if (!list.length) {
      pickGrid.innerHTML = '<p style="color:#6e5a47">見つかりませんでした。</p>';
      return;
    }
    list.slice(0, 400).forEach(function (path) {
      var b = document.createElement("button");
      b.type = "button";
      b.innerHTML =
        '<img src="/asset' + path + '" alt="" loading="lazy">' +
        "<span>" + path.split("/").pop() + "</span>";
      b.addEventListener("click", function () {
        if (onPick) onPick(path);
        closePicker();
      });
      pickGrid.appendChild(b);
    });
  }

  if (modal) {
    pickSearch.addEventListener("input", function () { renderPick(pickSearch.value); });
    modal.addEventListener("click", function (e) { if (e.target === modal) closePicker(); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && modal.classList.contains("is-open")) closePicker();
    });
    document.getElementById("pickClose").addEventListener("click", closePicker);
    pickUpload.addEventListener("change", function () {
      if (!pickUpload.files.length) return;
      uploadFiles(pickUpload.files).then(function (paths) {
        pickUpload.value = "";
        if (paths.length && onPick) {
          onPick(paths[0]);
          closePicker();
          toast("アップロードしました");
        }
      });
    });
  }

  function uploadFiles(files) {
    var form = new FormData();
    for (var i = 0; i < files.length; i++) form.append("file", files[i]);
    return fetch("/api/upload", { method: "POST", body: form })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        if (data.error) { toast(data.error, true); return []; }
        allImages = (data.paths || []).concat(allImages);
        return data.paths || [];
      })
      .catch(function () { toast("アップロードに失敗しました", true); return []; });
  }
  window.adminUpload = uploadFiles;

  /* ------------------------------------------------------ 画像フィールド */
  function setImageField(wrap, path) {
    var input = wrap.querySelector("input[data-path]");
    var prev = wrap.querySelector(".imgfield__preview");
    var label = wrap.querySelector(".imgfield__path");
    input.value = path;
    if (path) {
      prev.style.backgroundImage = 'url("/asset' + path + '")';
      prev.textContent = "";
    } else {
      prev.style.backgroundImage = "";
      prev.textContent = "画像なし";
    }
    label.textContent = path || "（未設定）";
  }

  document.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-act]");
    if (!btn) return;
    var act = btn.getAttribute("data-act");

    /* 画像を選ぶ */
    if (act === "pick-image") {
      var wrap = btn.closest(".imgfield");
      openPicker(function (path) { setImageField(wrap, path); });
    }

    /* 画像を外す */
    if (act === "clear-image") {
      setImageField(btn.closest(".imgfield"), "");
    }

    /* 画像リスト：追加 */
    if (act === "imglist-add") {
      var list = btn.closest(".field").querySelector(".imglist");
      openPicker(function (path) { addImageToList(list, path); }, { multiple: true });
    }

    /* 画像リスト：削除 */
    if (act === "imglist-del") {
      var item = btn.closest(".imglist__item");
      var parent = item.parentNode;
      item.remove();
      renumberImageList(parent);
    }

    /* 画像リスト：並べ替え */
    if (act === "imglist-left" || act === "imglist-right") {
      var it = btn.closest(".imglist__item");
      var box = it.parentNode;
      if (act === "imglist-left" && it.previousElementSibling) {
        box.insertBefore(it, it.previousElementSibling);
      } else if (act === "imglist-right" && it.nextElementSibling &&
                 it.nextElementSibling.classList.contains("imglist__item")) {
        box.insertBefore(it.nextElementSibling, it);
      }
      renumberImageList(box);
    }

    /* 繰り返し項目：追加 */
    if (act === "repeat-add") {
      addRepeatItem(btn);
    }

    /* 繰り返し項目：削除 */
    if (act === "repeat-del") {
      var card = btn.closest(".repeat-item");
      var host = card.parentNode;
      if (host.querySelectorAll(".repeat-item").length <= 1) {
        if (!confirm("最後の1件です。本当に削除しますか？")) return;
      }
      card.remove();
      renumberRepeat(host);
    }

    /* 繰り返し項目：並べ替え */
    if (act === "repeat-up" || act === "repeat-down") {
      var c = btn.closest(".repeat-item");
      var h = c.parentNode;
      if (act === "repeat-up" && c.previousElementSibling &&
          c.previousElementSibling.classList.contains("repeat-item")) {
        h.insertBefore(c, c.previousElementSibling);
      } else if (act === "repeat-down" && c.nextElementSibling &&
                 c.nextElementSibling.classList.contains("repeat-item")) {
        h.insertBefore(c.nextElementSibling, c);
      }
      renumberRepeat(h);
    }

    /* 本文に画像を挿入 */
    if (act === "insert-image") {
      var ta = document.querySelector(btn.getAttribute("data-target"));
      openPicker(function (path) {
        var pos = ta.selectionStart || ta.value.length;
        var snippet = "\n\n![](" + path + ")\n\n";
        ta.value = ta.value.slice(0, pos) + snippet + ta.value.slice(pos);
        ta.focus();
        ta.selectionStart = ta.selectionEnd = pos + snippet.length;
      }, { multiple: true });
    }
  });

  function addImageToList(list, path) {
    var item = document.createElement("div");
    item.className = "imglist__item";
    item.innerHTML =
      '<img src="/asset' + path + '" alt="">' +
      '<input type="hidden" data-path="" value="' + path + '">' +
      '<div class="imglist__tools">' +
      '<button type="button" data-act="imglist-left" title="左へ">←</button>' +
      '<button type="button" data-act="imglist-del" title="外す">✕</button>' +
      '<button type="button" data-act="imglist-right" title="右へ">→</button>' +
      "</div>";
    list.insertBefore(item, list.querySelector(".imglist__add"));
    renumberImageList(list);
  }

  function renumberImageList(list) {
    var base = list.getAttribute("data-base");
    list.querySelectorAll(".imglist__item input").forEach(function (input, i) {
      input.setAttribute("data-path", base + "[" + i + "]");
    });
  }

  function addRepeatItem(btn) {
    var host = document.querySelector(btn.getAttribute("data-host"));
    var items = host.querySelectorAll(":scope > .repeat-item");
    if (!items.length) return;
    var clone = items[items.length - 1].cloneNode(true);

    // 値を空にする（選択肢や真偽値は初期状態へ）
    clone.querySelectorAll("input[type=text], textarea").forEach(function (el) { el.value = ""; });
    clone.querySelectorAll("input[type=checkbox]").forEach(function (el) { el.checked = false; });
    clone.querySelectorAll("input[type=number]").forEach(function (el) { el.value = ""; });
    clone.querySelectorAll("select").forEach(function (el) { el.selectedIndex = 0; });
    clone.querySelectorAll(".imgfield").forEach(function (w) { setImageField(w, ""); });
    clone.querySelectorAll(".imglist__item").forEach(function (n) { n.remove(); });

    host.appendChild(clone);
    renumberRepeat(host);
    clone.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function renumberRepeat(host) {
    var base = host.getAttribute("data-base");
    var items = host.querySelectorAll(":scope > .repeat-item");
    items.forEach(function (item, i) {
      var no = item.querySelector(".repeat-item__no");
      if (no) no.textContent = i + 1;
      item.querySelectorAll("[data-path]").forEach(function (el) {
        var p = el.getAttribute("data-path");
        var rest = p.slice(p.indexOf("]") + 1);
        // base[<旧index>]<残り> → base[<新index>]<残り>
        if (p.indexOf(base + "[") === 0) {
          el.setAttribute("data-path", base + "[" + i + "]" + rest);
        }
      });
      item.querySelectorAll(".imglist").forEach(function (list) {
        var b = list.getAttribute("data-base");
        var r = b.slice(b.indexOf("]") + 1);
        list.setAttribute("data-base", base + "[" + i + "]" + r);
        renumberImageList(list);
      });
    });
  }

  /* --------------------------------------------- パソコンに保存する */
  // 受け取ったファイルをブラウザに保存させる
  function saveResponse(res) {
    var type = res.headers.get("Content-Type") || "";
    if (type.indexOf("application/json") >= 0) {
      return res.json().then(function (d) { throw new Error(d.error || "保存できませんでした"); });
    }
    var cd = res.headers.get("Content-Disposition") || "";
    var m = cd.match(/filename\*=UTF-8''([^;]+)/);
    var name = m ? decodeURIComponent(m[1]) : "画像";
    return res.blob().then(function (blob) {
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = name;
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    });
  }

  function postDownload(url, payload, btn, label) {
    btn.disabled = true;
    var before = btn.innerHTML;
    btn.textContent = "準備しています…";
    fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    })
      .then(saveResponse)
      .catch(function (e) { alert(e.message || "保存できませんでした"); })
      .then(function () { btn.disabled = false; btn.innerHTML = before; if (label) label(); });
  }

  /* 画像ライブラリでの選択と保存 */
  var savePicked = document.getElementById("savePicked");
  if (savePicked) {
    var pickedCount = document.getElementById("pickedCount");
    var pickAll = document.getElementById("pickAll");

    var refreshPicked = function () {
      var n = document.querySelectorAll("[data-pick]:checked").length;
      pickedCount.textContent = n;
      savePicked.disabled = !n;
      document.querySelectorAll("[data-pick]").forEach(function (c) {
        c.closest("figure").classList.toggle("is-picked", c.checked);
      });
    };

    document.addEventListener("change", function (e) {
      if (e.target.matches("[data-pick]")) refreshPicked();
    });

    if (pickAll) {
      pickAll.addEventListener("click", function () {
        var boxes = [...document.querySelectorAll("figure:not([hidden]) [data-pick]")];
        var turnOn = boxes.some(function (c) { return !c.checked; });
        boxes.forEach(function (c) { c.checked = turnOn; });
        pickAll.textContent = turnOn ? "選択を解除" : "すべて選ぶ";
        refreshPicked();
      });
    }

    savePicked.addEventListener("click", function () {
      var paths = [...document.querySelectorAll("[data-pick]:checked")]
        .map(function (c) { return c.getAttribute("data-pick"); });
      if (!paths.length) return;
      postDownload("/api/download", { paths: paths }, savePicked, refreshPicked);
    });
  }

  /* インスタ選択画面からの保存 */
  var chosenSave = document.getElementById("chosenSave");
  if (chosenSave) {
    chosenSave.addEventListener("click", function () {
      if (!chosen.length) return;
      postDownload("/api/instagram/download", { ids: chosen.slice() }, chosenSave);
    });
  }

  /* ------------------------------------------- 保存せずに確認する */
  var previewBtn = document.getElementById("previewBtn");
  if (previewBtn) {
    previewBtn.addEventListener("click", function () {
      var tab = window.open("", "_blank");
      previewBtn.disabled = true;
      var before = previewBtn.textContent;
      previewBtn.textContent = "作成中…";
      var done = function (msg) {
        previewBtn.disabled = false;
        previewBtn.textContent = before;
        if (tab) tab.close();
        alert(msg);
      };
      fetch("/api/preview/" + previewBtn.getAttribute("data-kind"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildTree())
      })
        .then(function (r) { return r.json(); })
        .then(function (d) {
          if (!d.ok) { done(d.error || "確認用のページを作れませんでした"); return; }
          previewBtn.disabled = false;
          previewBtn.textContent = before;
          if (tab) tab.location = d.url; else window.open(d.url, "_blank");
        })
        .catch(function () { done("確認用のページを作れませんでした"); });
    });
  }

  /* --------------------------- ブラウザの自動入力から入力欄を守る */
  // ブラウザは過去の入力を、別の欄にも勝手に入れてくることがある。
  // 画面を開いた直後に入っていたら、もとの内容に戻す。
  // 人が一度でも操作したあとは、何もしない（打った内容を消さないため）。
  (function guardAutofill() {
    var kinds = "text,search,url,email,tel,number,date,time,month,week";
    var sel = kinds.split(",").map(function (t) { return 'input[type=' + t + ']'; }).join(",") +
              ",input:not([type]),textarea";
    var fields = [].slice.call(document.querySelectorAll(sel))
      .filter(function (el) { return el.type !== "hidden" && !el.readOnly; });
    if (!fields.length) return;

    var interacted = false;
    ["pointerdown", "keydown"].forEach(function (ev) {
      document.addEventListener(ev, function () { interacted = true; }, { once: true, capture: true });
    });

    // ブラウザは「書き込み不可」の欄には自動入力しない。
    // クリックやタブで触れた瞬間に解除し、ふつうに入力できるようにする。
    function unlock(el) {
      if (el.hasAttribute("readonly")) el.removeAttribute("readonly");
    }
    document.addEventListener("pointerdown", function (e) {
      var el = e.target.closest && e.target.closest("input[readonly]");
      if (el) unlock(el);
    }, true);
    document.addEventListener("focusin", function (e) {
      if (e.target && e.target.matches && e.target.matches("input[readonly]")) unlock(e.target);
    }, true);

    fields.forEach(function (el) {
      el.setAttribute("autocomplete", "off");
      el.setAttribute("autocorrect", "off");
      el.setAttribute("autocapitalize", "off");
      el.setAttribute("spellcheck", "false");
      // 欄の名前を毎回変え、ブラウザが前回の入力と結び付けられないようにする
      if (!el.name) el.name = "f-" + Math.random().toString(36).slice(2, 10);
      el.__origin = el.defaultValue;      // サーバーが入れた、本来の内容
      el.__touched = false;

      // beforeinput は、人が打つ・貼る・日本語変換する場合には必ず出るが、
      // ブラウザの自動入力では出ない。これで確実に見分けられる。
      ["beforeinput", "keydown", "paste", "cut", "drop"].forEach(function (ev) {
        el.addEventListener(ev, function () { el.__touched = true; });
      });
      el.addEventListener("input", function () {
        if (!el.__touched && !interacted && el.value !== el.__origin) {
          el.value = el.__origin;          // 勝手に入った文字を打ち消す
        }
      });
    });

    function restore() {
      if (interacted) return;
      fields.forEach(function (el) {
        if (!el.__touched && el.value !== el.__origin) el.value = el.__origin;
      });
    }
    [0, 30, 100, 250, 500, 900, 1500].forEach(function (ms) { setTimeout(restore, ms); });
    window.addEventListener("load", restore);
    window.addEventListener("pageshow", restore);
  })();

  /* ------------------------------------------------------ 保存 */
  function buildTree() {
    var root = {};
    document.querySelectorAll("[data-path]").forEach(function (el) {
      var path = el.getAttribute("data-path");
      if (!path) return;
      var value;
      if (el.type === "checkbox") value = el.checked;
      else if (el.type === "number") value = el.value === "" ? "" : Number(el.value);
      else if (el.dataset.lines === "1") {
        value = el.value.split("\n").map(function (s) { return s.trim(); })
                        .filter(function (s) { return s.length; });
      } else value = el.value;

      var tokens = path.match(/[^.\[\]]+|\[\d+\]/g) || [];
      var cur = root;
      for (var i = 0; i < tokens.length; i++) {
        var t = tokens[i];
        var isIndex = t.charAt(0) === "[";
        var key = isIndex ? parseInt(t.slice(1, -1), 10) : t;
        var last = i === tokens.length - 1;
        if (last) {
          cur[key] = value;
        } else {
          var nextIsIndex = tokens[i + 1].charAt(0) === "[";
          if (cur[key] === undefined) cur[key] = nextIsIndex ? [] : {};
          cur = cur[key];
        }
      }
    });
    return compact(root);
  }

  // 削除でできた配列の穴を詰める
  function compact(node) {
    if (Array.isArray(node)) return node.filter(function (v) { return v !== undefined; }).map(compact);
    if (node && typeof node === "object") {
      Object.keys(node).forEach(function (k) { node[k] = compact(node[k]); });
      return node;
    }
    return node;
  }

  var saveBtn = document.getElementById("saveBtn");
  if (saveBtn) {
    saveBtn.addEventListener("click", function () {
      saveBtn.disabled = true;
      saveBtn.textContent = "保存中…";
      fetch(saveBtn.getAttribute("data-url"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildTree()),
      })
        .then(function (r) { return r.json(); })
        .then(function (data) {
          if (data.ok) {
            toast(data.message || "保存しました");
            window.onbeforeunload = null;
            if (data.redirect) setTimeout(function () { location.href = data.redirect; }, 700);
          } else {
            toast(data.error || "保存できませんでした", true);
          }
        })
        .catch(function () { toast("保存できませんでした", true); })
        .finally(function () {
          saveBtn.disabled = false;
          saveBtn.textContent = "保存する";
        });
    });
  }

  /* 未保存のまま離れようとしたら確認する */
  var dirty = false;
  document.addEventListener("input", function (e) {
    if (e.target.closest("form, .content__inner") && !dirty && saveBtn) {
      dirty = true;
      window.onbeforeunload = function () { return "保存していない変更があります。"; };
    }
  });

  /* ------------------------------------------------------ 画像ライブラリ */
  var drop = document.getElementById("dropzone");
  if (drop) {
    var input = document.getElementById("dropInput");
    ["dragenter", "dragover"].forEach(function (ev) {
      drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add("is-over"); });
    });
    ["dragleave", "drop"].forEach(function (ev) {
      drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove("is-over"); });
    });
    drop.addEventListener("drop", function (e) {
      if (e.dataTransfer.files.length) doUpload(e.dataTransfer.files);
    });
    drop.addEventListener("click", function () { input.click(); });
    input.addEventListener("change", function () {
      if (input.files.length) doUpload(input.files);
    });
    function doUpload(files) {
      toast("アップロード中…");
      uploadFiles(files).then(function (paths) {
        if (paths.length) { toast(paths.length + "件アップロードしました"); location.reload(); }
      });
    }
  }

  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-copy]");
    if (b) {
      navigator.clipboard.writeText(b.getAttribute("data-copy"));
      toast("パスをコピーしました");
    }
    var d = e.target.closest("[data-delete-image]");
    if (d) {
      var p = d.getAttribute("data-delete-image");
      if (!confirm(p + "\nこの画像をゴミ箱へ移動します。よろしいですか？")) return;
      fetch("/api/delete-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: p }),
      })
        .then(function (r) { return r.json(); })
        .then(function (data) {
          if (data.ok) { toast("移動しました"); location.reload(); }
          else toast(data.error || "削除できませんでした", true);
        });
    }
  });

  /* ------------------------------------------------------ 読み込み完了の目印
     （動作確認用。これが付いていればスクリプトは正常に読み込まれています） */
  document.documentElement.setAttribute("data-admin-js", "ready");

  /* ------------------------------------------------------ 一覧の絞り込み */
  var filter = document.getElementById("listFilter");
  if (filter) {
    var clearBtn = document.getElementById("filterClear");
    var note = document.getElementById("filterNote");

    function applyFilter() {
      var q = filter.value.trim().toLowerCase();
      var rows = document.querySelectorAll("[data-search]");
      var shown = 0;
      rows.forEach(function (row) {
        var hit = !q || row.getAttribute("data-search").toLowerCase().indexOf(q) >= 0;
        row.style.display = hit ? "" : "none";
        if (hit) shown++;
      });
      // 絞り込み中であることを、はっきり見せる
      if (note) {
        note.hidden = !q;
        note.textContent = q ? "「" + filter.value.trim() + "」で絞り込み中：" +
                               rows.length + "件中 " + shown + "件を表示" : "";
      }
      if (clearBtn) clearBtn.hidden = !q;
    }

    // ご本人が操作したかどうかは「キーを押したか」で見分ける。
    // ブラウザの自動入力は、人が打ったときと同じ合図を出すため、それでは区別できない。
    // beforeinput は、人が打つ・貼る・日本語変換する場合には必ず出るが、
    // ブラウザの自動入力では出ない。これで確実に見分けられる。
    var typed = false;
    ["beforeinput", "keydown", "paste", "cut", "drop"].forEach(function (ev) {
      filter.addEventListener(ev, function () { typed = true; });
    });

    filter.addEventListener("input", function () {
      if (!typed) {
        // キーを押していないのに文字が入った＝ブラウザが勝手に入れたもの
        filter.value = "";
        applyFilter();
        return;
      }
      applyFilter();
    });

    if (clearBtn) clearBtn.addEventListener("click", function () {
      filter.value = "";
      typed = false;
      applyFilter();
      filter.focus();
    });

    // 画面を開いた直後・戻ってきた直後にも、入っていれば消す
    function forceEmpty() {
      if (!typed && filter.value !== "") { filter.value = ""; applyFilter(); }
    }
    filter.value = "";
    applyFilter();
    [0, 50, 150, 400, 800, 1500, 3000].forEach(function (ms) { setTimeout(forceEmpty, ms); });
    window.addEventListener("load", forceEmpty);
    window.addEventListener("pageshow", function () { typed = false; forceEmpty(); });
  }

  /* ------------------------------------- インスタの投稿から記事をまるごと作る */
  // 投稿を選ぶと、タイトル・本文・写真や動画・サムネイルを入れる。保存はご本人が押す。
  var igDraftOpen = document.getElementById("igDraftOpen");
  if (igDraftOpen) {
    var postModal = document.getElementById("igPostModal");
    var postGrid = document.getElementById("igPostGrid");
    var postMore = document.getElementById("igPostMore");
    var postMoreBtn = document.getElementById("igPostMoreBtn");
    var postEnd = document.getElementById("igPostEnd");
    var postNext = "";
    var postsLoaded = false;
    var drafting = false;

    var fetchPosts = function (after) {
      return fetch("/api/instagram/posts" + (after ? "?after=" + encodeURIComponent(after) : ""))
        .then(function (r) { return r.json(); });
    };
    var closePosts = function () {
      if (!drafting) postModal.classList.remove("is-open");
    };
    var fieldOf = function (path) {
      return document.querySelector('[data-path="' + path + '"]');
    };
    var hasContent = function () {
      var t = fieldOf("meta.title"), b = fieldOf("body"), th = fieldOf("meta.thumbnail");
      return !!((t && t.value.trim()) || (b && b.value.trim()) || (th && th.value));
    };

    var fillDraft = function (d) {
      var t = fieldOf("meta.title"), b = fieldOf("body"), th = fieldOf("meta.thumbnail");
      if (t) { t.__touched = true; t.value = d.title || ""; }
      if (b) { b.__touched = true; b.value = d.body || ""; }
      if (th) setImageField(th.closest(".imgfield"), d.thumbnail || "");
      dirty = true;
      window.onbeforeunload = function () { return "保存していない変更があります。"; };
      [t, b, th && th.closest(".imgfield")].forEach(function (el) {
        if (!el) return;
        el.classList.add("is-filled");
        setTimeout(function () { el.classList.remove("is-filled"); }, 2400);
      });
    };

    var pickPost = function (post, tile) {
      if (drafting) return;
      if (hasContent() && !confirm("今入っているタイトル・本文・サムネイルを、この投稿の内容に置きかえます。よろしいですか？")) return;
      drafting = true;
      postModal.classList.add("is-busy");
      tile.classList.add("is-chosen");
      var label = tile.querySelector("span");
      var before = label.textContent;
      label.textContent = "写真・動画を取り込んでいます…（" + post.count + "点）";
      var done = function () {
        drafting = false;
        postModal.classList.remove("is-busy");
        tile.classList.remove("is-chosen");
        label.textContent = before;
      };
      fetch("/api/instagram/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: post.id })
      })
        .then(function (r) { return r.json(); })
        .then(function (d) {
          done();
          if (!d.ok) { alert(d.error || "取り込めませんでした"); return; }
          fillDraft(d);
          closePosts();
          window.scrollTo({ top: 0, behavior: "smooth" });
          toast("インスタの投稿から下書きを作りました。内容を確かめて「保存する」を押してください。");
          var notes = [];
          if (d.skipped) notes.push(d.skipped + "点は、大きすぎるなどの理由で入れられませんでした。");
          if (d.fallback) notes.push(d.fallback + "点の動画は取り込めなかったため、表紙の画像を入れました。");
          if (notes.length) alert(notes.join("\n"));
        })
        .catch(function () { done(); alert("取り込みに失敗しました。もう一度お試しください。"); });
    };

    var addPosts = function (items, next) {
      items.forEach(function (post) {
        var b = document.createElement("button");
        b.type = "button";
        var kind = (post.count > 1 ? post.count + "点" : "") +
                   (post.videos ? (post.count > 1 ? "・動画あり" : "動画") : "");
        b.innerHTML = '<img alt="" loading="lazy">' +
          (kind ? '<em class="tile-video"></em>' : "") + "<span></span>";
        b.querySelector("img").src = post.thumb;
        if (kind) b.querySelector("em").textContent = kind;
        b.querySelector("span").textContent = (post.date || "") + (post.caption ? "　" + post.caption : "");
        b.addEventListener("click", function () { pickPost(post, b); });
        postGrid.appendChild(b);
      });
      postNext = next || "";
      postMore.hidden = false;
      postMoreBtn.hidden = !postNext;
      postEnd.hidden = !!postNext;
    };

    var showPostMessage = function (text, isError) {
      postGrid.innerHTML = "";
      var p = document.createElement("p");
      p.style.color = isError ? "#b03a24" : "#6e5a47";
      p.textContent = text;
      postGrid.appendChild(p);
    };

    igDraftOpen.addEventListener("click", function () {
      postModal.classList.add("is-open");
      if (postsLoaded) return;
      postMore.hidden = true;
      showPostMessage("インスタグラムから読み込んでいます…");
      fetchPosts("")
        .then(function (d) {
          if (!d.configured) {
            showPostMessage("インスタグラムのカギがまだ登録されていません。本文の「本文に画像を入れる」→「インスタから選ぶ」から、先に登録してください。", true);
            return;
          }
          if (d.error) { showPostMessage(d.error, true); return; }
          if (!d.items.length) { showPostMessage("投稿が見つかりませんでした。"); return; }
          postGrid.innerHTML = "";
          postsLoaded = true;
          addPosts(d.items, d.next);
        })
        .catch(function () { showPostMessage("読み込みに失敗しました。", true); });
    });

    postMoreBtn.addEventListener("click", function () {
      if (!postNext) return;
      postMoreBtn.disabled = true;
      postMoreBtn.textContent = "読み込んでいます…";
      var reset = function () {
        postMoreBtn.disabled = false;
        postMoreBtn.textContent = "もっと前の投稿を見る";
      };
      fetchPosts(postNext)
        .then(function (d) {
          reset();
          if (d.error || !d.items) { toast(d.error || "読み込めませんでした。", true); return; }
          addPosts(d.items, d.next);
        })
        .catch(function () { reset(); toast("読み込みに失敗しました。", true); });
    });

    document.getElementById("igPostClose").addEventListener("click", closePosts);
    postModal.addEventListener("click", function (e) { if (e.target === postModal) closePosts(); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && postModal.classList.contains("is-open")) closePosts();
    });
  }

  /* ------------------------------------------- ホームページへの自動送信の状況 */
  // 保存すると、編集画面が裏で GitHub へ送る。その進み具合を画面の上に出す。
  var sendState = document.getElementById("sendState");
  if (sendState) {
    var sendText = document.getElementById("sendStateText");
    var sendNow = document.getElementById("sendNow");
    var sendFull = "";
    var marks = { waiting: "⏳ ", sending: "⏳ ", done: "✓ ", error: "⚠ ", unsent: "● " };

    var showSend = function (s) {
      var st = s.state || "idle";
      sendState.hidden = st === "idle";
      sendState.className = "sendstate sendstate--" + st;
      sendText.textContent = (marks[st] || "") + String(s.message || "").split("\n")[0];
      sendFull = String(s.message || "") + (s.detail ? "\n\n" + String(s.detail).slice(0, 1500) : "");
      sendState.title = st === "error" ? "クリックすると詳しい内容が出ます" : sendFull;
      sendNow.hidden = !(st === "error" || st === "unsent");
      sendNow.textContent = st === "error" ? "もう一度送る" : "今すぐ送る";
      sendNow.disabled = false;
      return st;
    };

    var pollSend = function () {
      fetch("/api/publish/status")
        .then(function (r) { return r.json(); })
        .then(function (s) {
          var st = showSend(s);
          setTimeout(pollSend, st === "waiting" || st === "sending" ? 1500 : 5000);
        })
        .catch(function () { setTimeout(pollSend, 10000); });
    };

    sendText.addEventListener("click", function () {
      if (sendState.classList.contains("sendstate--error")) alert(sendFull);
    });

    sendNow.addEventListener("click", function () {
      sendNow.disabled = true;
      fetch("/api/publish", { method: "POST" })
        .then(function (r) { return r.json(); })
        .then(showSend)
        .catch(function () { sendNow.disabled = false; });
    });

    pollSend();
  }
})();
