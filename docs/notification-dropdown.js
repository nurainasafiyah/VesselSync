(() => {
  const notificationFields =
    "id, title, body, created_at, read_at";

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

    const empty = document.createElement("div");
    empty.className = "notifications-empty";
    empty.setAttribute("role", "status");
    empty.setAttribute("aria-live", "polite");
    empty.hidden = true;

    panel.append(header, list, empty);
    return panel;
  }

  function setStatus(panel, message) {
    const empty = panel.querySelector(".notifications-empty");
    empty.textContent = message;
    empty.hidden = !message;
  }

  function setUnreadCount(button, count) {
    const badge = button.querySelector(".notification-dot");
    if (!badge) return;

    badge.textContent = count > 99 ? "99+" : String(count);
    badge.hidden = count === 0;
    button.setAttribute(
      "aria-label",
      count === 1 ? "Notifications, 1 unread" : `Notifications, ${count} unread`,
    );
  }

  function formatCreatedAt(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Unknown time";

    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(date);
  }

  function updateControls(state, panel) {
    const markRead = panel.querySelector(".mark-notifications-read");
    markRead.disabled = state.loading || state.mutating || state.unreadCount === 0;
    panel.setAttribute("aria-busy", String(state.loading || state.mutating));
  }

  async function loadNotifications(button, panel, state) {
    if (state.loading) return;

    state.loading = true;
    updateControls(state, panel);
    if (!panel.querySelector(".notification-list").childElementCount) {
      setStatus(panel, "Loading notifications...");
    } else {
      setStatus(panel, "");
    }

    try {
      const { data: authData, error: authError } =
        await supabaseClient.auth.getUser();
      if (authError) throw authError;
      if (!authData.user) {
        throw new Error("No authenticated user is available.");
      }

      const userId = authData.user.id;
      const [notificationsResult, unreadResult] = await Promise.all([
        supabaseClient
          .from("notifications")
          .select(notificationFields)
          .eq("user_id", userId)
          .order("created_at", { ascending: false }),
        supabaseClient
          .from("notifications")
          .select("id", { count: "exact", head: true })
          .eq("user_id", userId)
          .is("read_at", null),
      ]);

      if (notificationsResult.error) throw notificationsResult.error;
      if (unreadResult.error) throw unreadResult.error;

      const notifications = notificationsResult.data;
      if (!Array.isArray(notifications)) {
        throw new Error("The notifications query returned an invalid result.");
      }
      if (typeof unreadResult.count !== "number") {
        throw new Error("The unread notification count was unavailable.");
      }

      state.unreadCount = unreadResult.count;
      setUnreadCount(button, state.unreadCount);

      const list = panel.querySelector(".notification-list");
      list.replaceChildren();
      notifications.forEach((notification) => {
        const isUnread = notification.read_at === null;
        const item = document.createElement("div");
        item.className = "notification-item";

        const indicator = document.createElement("span");
        indicator.className = "notification-indicator";
        indicator.setAttribute("aria-hidden", "true");
        indicator.hidden = !isUnread;

        const copy = document.createElement("div");
        copy.className = "notification-copy";
        const title = document.createElement("strong");
        title.textContent = notification.title;
        const body = document.createElement("span");
        body.className = "notification-body";
        body.textContent = notification.body;
        const time = document.createElement("time");
        time.dateTime = notification.created_at;
        time.textContent = formatCreatedAt(notification.created_at);
        copy.append(title, body, time);
        item.append(indicator, copy);

        if (isUnread) {
          item.setAttribute("role", "button");
          item.tabIndex = 0;
          item.setAttribute("aria-label", `Mark notification as read: ${notification.title}`);

          const markOneRead = async () => {
            if (state.loading || state.mutating) return;
            state.mutating = true;
            item.setAttribute("aria-disabled", "true");
            updateControls(state, panel);

            try {
              const { error } = await supabaseClient.rpc("mark_notification_read", {
                p_notification_id: notification.id,
              });
              if (error) throw error;
              state.mutating = false;
              await loadNotifications(button, panel, state);
            } catch (error) {
              state.mutating = false;
              item.removeAttribute("aria-disabled");
              updateControls(state, panel);
              console.error("Unable to mark notification as read.", error);
              setStatus(panel, "Unable to mark notification as read. Please try again.");
            }
          };

          item.addEventListener("click", (event) => {
            event.stopPropagation();
            markOneRead();
          });
          item.addEventListener("keydown", (event) => {
            if (event.key !== "Enter" && event.key !== " ") return;
            event.preventDefault();
            markOneRead();
          });
        }

        list.append(item);
      });

      setStatus(panel, notifications.length ? "" : "No notifications yet");
    } catch (error) {
      console.error("Unable to load notifications.", error);
      setStatus(panel, "Unable to load notifications. Please try again.");
    } finally {
      state.loading = false;
      updateControls(state, panel);
    }
  }

  function initializeNotifications() {
    document
      .querySelectorAll(
        '.icon-button[aria-label="Notifications"], .notification-button[aria-label="Notifications"]',
      )
      .forEach((originalButton) => {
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

        const state = { loading: false, mutating: false, unreadCount: 0 };
        setUnreadCount(button, 0);
        updateControls(state, panel);

        button.addEventListener("click", (event) => {
          event.stopPropagation();
          const opening = panel.hidden;
          panel.hidden = !opening;
          button.setAttribute("aria-expanded", String(opening));
          if (opening) loadNotifications(button, panel, state);
        });

        panel.querySelector(".mark-notifications-read").addEventListener("click", async (event) => {
          event.stopPropagation();
          if (state.loading || state.mutating || state.unreadCount === 0) return;

          state.mutating = true;
          updateControls(state, panel);
          try {
            const { error } = await supabaseClient.rpc("mark_all_notifications_read");
            if (error) throw error;
            state.mutating = false;
            await loadNotifications(button, panel, state);
          } catch (error) {
            state.mutating = false;
            updateControls(state, panel);
            console.error("Unable to mark all notifications as read.", error);
            setStatus(panel, "Unable to mark all notifications as read. Please try again.");
          }
        });

        loadNotifications(button, panel, state);
      });
  }

  if (document.readyState !== "complete") {
    document.addEventListener("DOMContentLoaded", initializeNotifications, { once: true });
  } else {
    initializeNotifications();
  }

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
      const button = panel.parentElement.querySelector(".icon-button, .notification-button");
      if (button) button.setAttribute("aria-expanded", "false");
    });
  });
})();
