(() => {
  const notifications = [
    ["New booking request from Ahmad Test", "2 hours ago"],
    ["Owner account pending approval — Ahmad Test", "1 day ago"],
    ["Maintenance due for MV Ocean Star", "2 days ago"],
  ];

  function createPanel() {
    const panel = document.createElement("section");
    panel.className = "notification-panel";
    panel.id = "notification-panel";
    panel.setAttribute("aria-label", "Notifications");
    panel.hidden = true;

    const header = document.createElement("div");
    header.className = "notification-panel-header";
    const heading = document.createElement("h3");
    heading.textContent = "Notifications";
    const markRead = document.createElement("button");
    markRead.type = "button";
    markRead.className = "mark-notifications-read";
    markRead.textContent = "Mark all as read";
    header.append(heading, markRead);

    const list = document.createElement("div");
    list.className = "notification-list";
    notifications.forEach(([title, time]) => {
      const item = document.createElement("div");
      item.className = "notification-item";
      item.innerHTML =
        '<span class="notification-indicator" aria-hidden="true"></span>' +
        '<div class="notification-copy"><strong></strong><time></time></div>';
      item.querySelector("strong").textContent = title;
      item.querySelector("time").textContent = time;
      list.append(item);
    });

    const empty = document.createElement("div");
    empty.className = "notifications-empty";
    empty.textContent = "No new notifications";
    empty.hidden = true;

    panel.append(header, list, empty);
    return panel;
  }

  document.querySelectorAll(".icon-button[aria-label=\"Notifications\"], .notification-button[aria-label=\"Notifications\"]").forEach((originalButton) => {
    const button = originalButton.cloneNode(true);
    originalButton.replaceWith(button);
    let wrap = button.closest(".notification-wrap");
    if (!wrap) {
      wrap = document.createElement("div");
      wrap.className = "notification-wrap";
      button.parentNode.insertBefore(wrap, button);
      wrap.append(button);
    }

    const existingPanel = wrap.querySelector(".notification-panel");
    if (existingPanel) existingPanel.remove();
    const panel = createPanel();
    wrap.append(panel);

    button.id ||= "notification-toggle";
    button.setAttribute("aria-expanded", "false");
    button.setAttribute("aria-controls", "notification-panel");

    button.addEventListener("click", (event) => {
      event.stopPropagation();
      const opening = panel.hidden;
      panel.hidden = !opening;
      button.setAttribute("aria-expanded", String(opening));
    });

    panel.querySelector(".mark-notifications-read").addEventListener("click", (event) => {
      event.stopPropagation();
      panel.querySelectorAll(".notification-item").forEach((item) => item.remove());
      panel.querySelector(".notifications-empty").hidden = false;
      const dot = button.querySelector(".notification-dot");
      if (dot) dot.hidden = true;
    });
  });

  document.addEventListener("click", (event) => {
    document.querySelectorAll(".notification-panel").forEach((panel) => {
      if (!panel.hidden && !panel.contains(event.target) && !panel.parentElement.contains(event.target)) {
        panel.hidden = true;
        const button = panel.parentElement.querySelector(".icon-button, .notification-button");
        if (button) button.setAttribute("aria-expanded", "false");
      }
    });
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    document.querySelectorAll(".notification-panel").forEach((panel) => {
      panel.hidden = true;
    });
  });
})();
