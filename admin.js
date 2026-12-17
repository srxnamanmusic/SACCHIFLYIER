
"use strict";

/* =====================================
   SACCHI FLYIER ADMIN
   Payment demo + Customer review manager
   ===================================== */

document.addEventListener("DOMContentLoaded", () => {

  const API_BASE =
    "https://sacchi-flyier-reviews-tr3t.onrender.com";

  const KEY_NAME = "sf_admin_session_key";

  const $ = id => document.getElementById(id);

  const transactions = [
    {
      id: "SP-DEMO-1001",
      customer: "Alex Morgan",
      amount: 49.99,
      currency: "USD",
      status: "Success",
      date: "2026-11-10"
    },
    {
      id: "SP-DEMO-1002",
      customer: "Jordan Lee",
      amount: 29.50,
      currency: "USD",
      status: "Pending",
      date: "2026-11-10"
    },
    {
      id: "SP-DEMO-1003",
      customer: "Taylor Smith",
      amount: 75.00,
      currency: "USD",
      status: "Success",
      date: "2026-11-09"
    },
    {
      id: "SP-DEMO-1004",
      customer: "Casey Brown",
      amount: 19.99,
      currency: "USD",
      status: "Failed",
      date: "2026-11-09"
    },
    {
      id: "SP-DEMO-1005",
      customer: "Riley Wilson",
      amount: 89.00,
      currency: "USD",
      status: "Success",
      date: "2026-11-08"
    }
  ];

  let adminKey = sessionStorage.getItem(KEY_NAME) || "";
  let currentStatus = "pending";
  let currentReviews = [];

  /* -----------------------------
     GENERAL HELPERS
  ----------------------------- */

  function showToast(message) {
    const toast = $("toast");
    if (!toast) return;

    toast.textContent = message;
    toast.classList.add("show");

    window.setTimeout(() => {
      toast.classList.remove("show");
    }, 3000);
  }

  function setMessage(element, message, type) {
    if (!element) return;

    element.textContent = message;
    element.className = type
      ? "message " + type
      : "message";
  }

  function formatMoney(amount, currency) {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency
    }).format(amount);
  }

  function csvCell(value) {
    return '"' + String(value ?? "").replace(/"/g, '""') + '"';
  }

  function downloadCSV(filename, headings, rows) {
    const content = [
      headings,
      ...rows
    ].map(row => row.map(csvCell).join(",")).join("\r\n");

    const blob = new Blob(
      ["\uFEFF" + content],
      { type: "text/csv;charset=utf-8;" }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = filename;

    document.body.appendChild(link);
    link.click();
    link.remove();

    URL.revokeObjectURL(url);
  }

  /* -----------------------------
     PAYMENT DEMO
  ----------------------------- */

  function updateSummary() {
    const successful = transactions.filter(
      item => item.status === "Success"
    );

    const pending = transactions.filter(
      item => item.status === "Pending"
    );

    const total = successful.reduce(
      (sum, item) => sum + item.amount,
      0
    );

    $("totalProcessed").textContent =
      formatMoney(total, "USD");

    $("successfulCount").textContent = successful.length;
    $("pendingCount").textContent = pending.length;
  }

  function renderTransactions(data) {
    const tbody = $("transactionRows");
    tbody.replaceChildren();

    if (!data.length) {
      const row = document.createElement("tr");
      const cell = document.createElement("td");

      cell.colSpan = 5;
      cell.textContent = "No matching demo transactions.";

      row.appendChild(cell);
      tbody.appendChild(row);
    }

    data.forEach(item => {
      const row = document.createElement("tr");

      const values = [
        item.id,
        item.customer,
        item.date,
        formatMoney(item.amount, item.currency)
      ];

      values.forEach(value => {
        const cell = document.createElement("td");
        cell.textContent = value;
        row.appendChild(cell);
      });

      const statusCell = document.createElement("td");
      const badge = document.createElement("span");

      badge.className = "status " + item.status.toLowerCase();
      badge.textContent = item.status;

      statusCell.appendChild(badge);
      row.appendChild(statusCell);

      tbody.appendChild(row);
    });

    $("resultCount").textContent =
      "Showing " + data.length + " sample transaction(s).";
  }

  $("searchInput").addEventListener("input", event => {
    const term = event.target.value.trim().toLowerCase();

    const filtered = transactions.filter(item =>
      item.id.toLowerCase().includes(term) ||
      item.customer.toLowerCase().includes(term) ||
      item.status.toLowerCase().includes(term)
    );

    renderTransactions(filtered);
  });

  $("exportButton").addEventListener("click", () => {
    downloadCSV(
      "sacchi-flyier-demo-transactions.csv",
      ["Transaction ID", "Customer", "Amount", "Currency", "Status", "Date"],
      transactions.map(item => [
        item.id,
        item.customer,
        item.amount,
        item.currency,
        item.status,
        item.date
      ])
    );

    showToast("Demo transaction report exported.");
  });

  $("linkButton").addEventListener("click", () => {
    $("linkMessage").textContent =
      "Demo only: no real payment link was created.";

    showToast("Demo mode: no payment link created.");
  });

  /* -----------------------------
     REVIEWS API
  ----------------------------- */

  async function apiRequest(path, options = {}) {
    const response = await fetch(API_BASE + path, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + adminKey,
        ...(options.headers || {})
      }
    });

    let result;

    try {
      result = await response.json();
    } catch {
      throw new Error("The Reviews API returned an invalid response.");
    }

    if (!response.ok || result.success === false) {
      if (response.status === 401 || response.status === 403) {
        logout(false);
      }

      throw new Error(
        result.message || "Reviews API request failed."
      );
    }

    return result;
  }

  function setConnected(connected) {
    $("connectionStatus").textContent = connected
      ? "Reviews: Connected"
      : "Reviews: Not connected";

    $("apiSetting").textContent = connected
      ? "Connected"
      : "Disconnected";

    $("loginPanel").hidden = connected;
    $("reviewManager").hidden = !connected;
    $("logoutButton").hidden = !connected;
  }

  /* -----------------------------
     LIVE REVIEW STATISTICS
  ----------------------------- */

  async function loadReviewStatistics() {
    if (!adminKey) return;

    try {
      // Retrieve each review status separately.
      const [pending, approved, rejected] = await Promise.all([
        apiRequest("/api/admin/reviews?status=pending"),
        apiRequest("/api/admin/reviews?status=approved"),
        apiRequest("/api/admin/reviews?status=rejected")
      ]);

      const pendingTotal =
        Number(pending.total ?? pending.reviews.length);

      const approvedTotal =
        Number(approved.total ?? approved.reviews.length);

      const rejectedTotal =
        Number(rejected.total ?? rejected.reviews.length);

      const totalReviews =
        pendingTotal + approvedTotal + rejectedTotal;

      // Average rating is calculated from returned approved reviews.
      const ratings = approved.reviews
        .map(review => Number(review.rating))
        .filter(rating =>
          Number.isFinite(rating) && rating >= 1 && rating <= 5
        );

      const averageRating = ratings.length
        ? ratings.reduce((sum, rating) => sum + rating, 0) /
          ratings.length
        : null;

      $("statTotalReviews").textContent = totalReviews;

      $("statAverageRating").textContent =
        averageRating === null
          ? "—"
          : averageRating.toFixed(1) + " / 5";

      $("statPendingReviews").textContent = pendingTotal;
      $("statApprovedReviews").textContent = approvedTotal;

      // Update existing review counters too.
      $("reviewCount").textContent = totalReviews;
      $("pendingReviewsCount").textContent = pendingTotal;

      $("reviewSummary").textContent =
        "Live customer review statistics";

    } catch (error) {
      console.error("Review statistics error:", error.message);
    }
  }

  /* -----------------------------
     ADMIN LOGIN
  ----------------------------- */

  async function connectAdmin(key) {
    adminKey = key;

    const loginButton = $("loginButton");
    loginButton.disabled = true;
    loginButton.textContent = "Connecting...";

    try {
      const result = await apiRequest(
        "/api/admin/reviews?status=pending"
      );

      if (!Array.isArray(result.reviews)) {
        throw new Error("Unexpected reviews API response.");
      }

      adminKey = key;
      sessionStorage.setItem(KEY_NAME, key);

      setConnected(true);

      $("loginMessage").textContent = "";

      showToast("Administrator connected.");

      await loadReviewStatistics();
      await loadReviews("pending");

    } catch (error) {
      adminKey = "";
      sessionStorage.removeItem(KEY_NAME);

      setConnected(false);

      $("loginMessage").textContent = error.message;
      $("loginMessage").className = "helper-text";

    } finally {
      loginButton.disabled = false;
      loginButton.textContent = "Connect securely";
    }
  }

  $("loginForm").addEventListener("submit", event => {
    event.preventDefault();

    const key = $("adminKey").value.trim();

    if (!key) {
      $("loginMessage").textContent =
        "Please enter your administrator API key.";
      return;
    }

    connectAdmin(key);
  });

  function logout(showMessage = true) {
    adminKey = "";
    currentReviews = [];

    sessionStorage.removeItem(KEY_NAME);

    $("adminKey").value = "";
    $("reviewCount").textContent = "—";
    $("reviewSummary").textContent = "Connect admin access";

    $("statTotalReviews").textContent = "—";
    $("statAverageRating").textContent = "—";
    $("statPendingReviews").textContent = "—";
    $("statApprovedReviews").textContent = "—";
    $("pendingReviewsCount").textContent = "—";

    setConnected(false);

    $("reviewsList").replaceChildren();

    if (showMessage) {
      showToast("You have logged out.");
    }
  }

  $("logoutButton").addEventListener("click", () => {
    logout(true);
  });

  /* -----------------------------
     REVIEW FILTERS
  ----------------------------- */

  $("reviewFilters").addEventListener("click", event => {
    const button = event.target.closest("[data-status]");

    if (!button) return;

    currentStatus = button.dataset.status;

    document.querySelectorAll(".filter-btn").forEach(item => {
      item.classList.toggle("active", item === button);
    });

    loadReviews(currentStatus);
  });

  $("refreshReviews").addEventListener("click", async () => {
    await loadReviewStatistics();
    await loadReviews(currentStatus);
  });

  /* -----------------------------
     LOAD REVIEWS
  ----------------------------- */

  async function loadReviews(status) {
    if (!adminKey) return;

    const list = $("reviewsList");

    list.replaceChildren();

    const loading = document.createElement("p");
    loading.className = "empty-state";
    loading.textContent = "Loading customer reviews...";
    list.appendChild(loading);

    setMessage($("reviewMessage"), "Loading...", "");

    try {
      const result = await apiRequest(
        "/api/admin/reviews?status=" + encodeURIComponent(status)
      );

      if (!Array.isArray(result.reviews)) {
        throw new Error("The API did not return a review list.");
      }

      currentReviews = result.reviews;

      $("reviewCount").textContent =
        result.total ?? currentReviews.length;

      $("reviewSummary").textContent =
        "Showing " + status + " reviews";

      renderReviews(currentReviews);

      setMessage(
        $("reviewMessage"),
        currentReviews.length + " " + status + " review(s) loaded.",
        "success"
      );

      await loadReviewStatistics();

    } catch (error) {
      list.replaceChildren();

      const message = document.createElement("p");
      message.className = "empty-state";
      message.textContent = error.message;

      list.appendChild(message);

      setMessage(
        $("reviewMessage"),
        error.message,
        "error"
      );
    }
  }

  /* -----------------------------
     DISPLAY REVIEWS
  ----------------------------- */

  function renderReviews(reviews) {
    const list = $("reviewsList");
    list.replaceChildren();

    if (!reviews.length) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent =
        "No " + currentStatus + " customer reviews found.";

      list.appendChild(empty);
      return;
    }

    reviews.forEach(review => {
      const card = document.createElement("article");
      card.className = "review-item";

      const top = document.createElement("div");
      top.className = "review-top";

      const customer = document.createElement("div");

      const name = document.createElement("div");
      name.className = "review-name";
      name.textContent = review.customer_name || "Customer";

      const meta = document.createElement("div");
      meta.className = "review-meta";
      meta.textContent =
        "Product: " + (review.product_id || "Unknown") +
        " • " + (review.customer_email || "No email");

      customer.append(name, meta);

      const badge = document.createElement("span");
      badge.className = "review-status " +
        String(review.status || "").toLowerCase();
      badge.textContent = review.status || "Unknown";

      top.append(customer, badge);

      const stars = document.createElement("div");
      stars.className = "review-stars";

      const rating = Number(review.rating) || 0;

      stars.textContent =
        "★".repeat(Math.max(0, Math.min(5, rating))) +
        "☆".repeat(5 - Math.max(0, Math.min(5, rating)));

      const text = document.createElement("p");
      text.className = "review-text";
      text.textContent =
        review.review_text || "No review text available.";

      const date = document.createElement("div");
      date.className = "review-meta";

      date.textContent = review.created_at
        ? "Submitted: " + new Date(review.created_at).toLocaleString()
        : "Submission date unavailable";

      card.append(top, stars, text, date);

      if (currentStatus === "pending") {
        const actions = document.createElement("div");
        actions.className = "review-actions";

        const approve = document.createElement("button");
        approve.className = "approve-btn";
        approve.textContent = "✓ Approve";

        const reject = document.createElement("button");
        reject.className = "reject-btn";
        reject.textContent = "✕ Reject";

        approve.addEventListener("click", () => {
          updateReview(review.id, "approved", approve, reject);
        });

        reject.addEventListener("click", () => {
          updateReview(review.id, "rejected", reject, approve);
        });

        actions.append(approve, reject);
        card.appendChild(actions);
      }

      list.appendChild(card);
    });
  }

  /* -----------------------------
     APPROVE / REJECT
  ----------------------------- */

  async function updateReview(id, status, button, otherButton) {
    if (!adminKey || !id) return;

    const originalText = button.textContent;

    button.disabled = true;
    otherButton.disabled = true;
    button.textContent = "Updating...";

    try {
      await apiRequest(
        "/api/admin/reviews/" + encodeURIComponent(id),
        {
          method: "PATCH",
          body: JSON.stringify({ status: status })
        }
      );

      showToast("Review " + status + " successfully.");

      await loadReviewStatistics();
      await loadReviews(currentStatus);

    } catch (error) {
      button.disabled = false;
      otherButton.disabled = false;
      button.textContent = originalText;

      showToast(error.message);
    }
  }

  /* -----------------------------
     REVIEW CSV EXPORT
  ----------------------------- */

  $("exportReviews").addEventListener("click", () => {
    if (!adminKey || !currentReviews.length) {
      showToast("No reviews available to export.");
      return;
    }

    downloadCSV(
      "sacchi-flyier-" + currentStatus + "-reviews.csv",
      [
        "Review ID",
        "Product ID",
        "Customer Name",
        "Customer Email",
        "Rating",
        "Review",
        "Status",
        "Created At"
      ],
      currentReviews.map(review => [
        review.id,
        review.product_id,
        review.customer_name,
        review.customer_email,
        review.rating,
        review.review_text,
        review.status,
        review.created_at
      ])
    );

    showToast("Review report exported.");
  });

  /* -----------------------------
     MOBILE NAVIGATION
  ----------------------------- */

  const sidebar = $("sidebar");

  $("menuButton").addEventListener("click", () => {
    sidebar.classList.toggle("open");
  });

  sidebar.querySelectorAll("a").forEach(link => {
    link.addEventListener("click", () => {
      sidebar.classList.remove("open");
    });
  });

  document.querySelectorAll(".nav-link").forEach(link => {
    link.addEventListener("click", () => {
      document.querySelectorAll(".nav-link").forEach(item => {
        item.classList.remove("active");
      });

      link.classList.add("active");
    });
  });

  /* -----------------------------
     INITIALIZE
  ----------------------------- */

  updateSummary();
  renderTransactions(transactions);
  setConnected(false);

  if (adminKey) {
    connectAdmin(adminKey);
  }

});
