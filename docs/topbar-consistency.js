(() => {
  function pageName() {
    const file = window.location.pathname.split("/").pop() || "dashboard-vessel-list.html";
    if (file === "dashboard-vessel-list.html" && window.location.hash === "#vessel-list") {
      return "Vessels";
    }
    return {
      "dashboard-vessel-list.html": "Dashboard",
      "vessels.html": "Vessels",
      "owners.html": "Owners",
      "bookings.html": "Bookings",
      "maintenance.html": "Maintenance",
      "repair-history.html": "Repair History",
      "reports.html": "Reports",
      "settings.html": "Settings",
    }[file] || "Dashboard";
  }

  function dateText() {
    return new Intl.DateTimeFormat("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(new Date());
  }

  function createTopbar() {
    const existingFullName = document.querySelector("[data-auth-full-name]")?.textContent?.trim();
    const existingRole = document.querySelector("[data-auth-role]")?.textContent?.trim();
    const existingInitials = document.querySelector("[data-auth-initials]")?.textContent?.trim();
    const fullName =
      existingFullName && existingFullName !== "Admin User"
        ? existingFullName
        : "Admin User";
    const role = existingRole || "Administrator";
    const initials = existingInitials ||
      fullName.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0].toUpperCase()).join("");

    const header = document.createElement("header");
    header.className = "topbar admin-topbar";

    const breadcrumb = document.createElement("nav");
    breadcrumb.className = "admin-topbar-breadcrumb";
    breadcrumb.setAttribute("aria-label", "Breadcrumb");
    breadcrumb.innerHTML =
      '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m2.5 7.1 5.5-4.3 5.5 4.3v6a.8.8 0 0 1-.8.8H3.3a.8.8 0 0 1-.8-.8v-6Z" stroke="currentColor" stroke-linejoin="round" stroke-width="1.2"/><path d="M6.2 13.9V9h3.6v4.9" stroke="currentColor" stroke-linejoin="round" stroke-width="1.2"/></svg>' +
      "<span>Workspace</span><span>/</span>";
    const page = document.createElement("strong");
    page.textContent = pageName();
    breadcrumb.append(page);

    const actions = document.createElement("div");
    actions.className = "topbar-actions admin-topbar-actions";

    const date = document.createElement("span");
    date.className = "admin-topbar-date";
    date.textContent = dateText();

    const wrap = document.createElement("div");
    wrap.className = "notification-wrap";
    wrap.innerHTML =
      '<button class="icon-button" type="button" aria-label="Notifications" aria-expanded="false" aria-controls="notification-panel">' +
      '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M15.8 7.9a5.8 5.8 0 0 0-11.6 0c0 6-2 6-2 7.3h15.6c0-1.3-2-1.3-2-7.3ZM8 17.1h4" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.4"/></svg>' +
      '<span class="notification-dot" aria-hidden="true"></span></button>';

    const user = document.createElement("div");
    user.className = "user-menu";
    user.setAttribute("data-auth-user-menu", "");
    user.innerHTML =
      '<span class="avatar" data-auth-initials aria-hidden="true"></span>' +
      '<span class="user-details"><strong data-auth-full-name></strong><span data-auth-role></span></span>';
    user.querySelector("[data-auth-initials]").textContent = initials;
    user.querySelector("[data-auth-full-name]").textContent = fullName;
    user.querySelector("[data-auth-role]").textContent = role;

    actions.append(date, wrap, user);
    header.append(breadcrumb, actions);

    return header;
  }

  function renderTopbar() {
    const mainContent = document.querySelector(".main-content");
    if (!mainContent) return;

    const existing = mainContent.querySelector(":scope > header.topbar");
    const topbar = createTopbar();
    if (existing) {
      existing.replaceWith(topbar);
    } else {
      const bookingsBreadcrumb = mainContent.querySelector(":scope > nav.breadcrumb");
      if (bookingsBreadcrumb) bookingsBreadcrumb.remove();
      mainContent.querySelectorAll(":scope > header.page-header .header-date").forEach((date) => date.remove());
      mainContent.prepend(topbar);
    }
  }

  renderTopbar();
})();
