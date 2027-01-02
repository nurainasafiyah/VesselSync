(function () {
  "use strict";

  var STORAGE_KEY = "vesselsync_maintenance_menu_open";
  var subPages = ["maintenance.html", "inspections.html"];
  var currentPage = window.location.pathname.split("/").pop().toLowerCase();
  var isSubPage = subPages.indexOf(currentPage) !== -1;

  function readStoredState() {
    try {
      return window.localStorage.getItem(STORAGE_KEY) === "true";
    } catch (_) {
      return false;
    }
  }

  function writeStoredState(open) {
    try {
      window.localStorage.setItem(STORAGE_KEY, String(open));
    } catch (_) {}
  }

  document.querySelectorAll(".sidebar .maintenance-group").forEach(function (group) {
    var parent = group.querySelector(".maintenance-parent");
    var subnav = group.querySelector(".maintenance-subnav");
    if (!parent || !subnav) return;

    var chevron = document.createElement("span");
    chevron.className = "maintenance-chevron";
    chevron.setAttribute("aria-hidden", "true");
    parent.appendChild(chevron);
    parent.setAttribute("role", "button");
    parent.setAttribute("tabindex", "0");

    function setOpen(open) {
      group.classList.toggle("is-open", open);
      group.classList.toggle("is-closed", !open);
      chevron.textContent = open ? "⌄" : "›";
      parent.setAttribute("aria-expanded", String(open));
      subnav.setAttribute("aria-hidden", String(!open));
    }

    var open = isSubPage ? true : readStoredState();
    setOpen(open);

    function toggle() {
      var nextOpen = group.classList.contains("is-closed");
      if (isSubPage) nextOpen = true;
      setOpen(nextOpen);
      writeStoredState(nextOpen);
    }

    parent.addEventListener("click", toggle);
    parent.addEventListener("keydown", function (event) {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        toggle();
      }
    });
  });
})();
