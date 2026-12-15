(() => {
  const sizes = [
    "22", "24", "26", "28", "30", "32", "34", "XS",
    "S", "M", "L", "XL", "2XL", "3XL", "4XL", "5XL",
    "6XL", "7XL", "8XL", "9XL", "10XL",
  ];
  const config = window.TROOPERS_ORDER_CONFIG;
  const byId = (id) => document.getElementById(id);
  const adminButton = byId("admin-login");
  const orderButton = byId("order-button");
  const cartButton = byId("cart-button");
  const cartDialog = byId("cart-dialog");
  const cartCount = byId("cart-count");
  const cartList = byId("cart-list");
  const cartJobList = byId("cart-job-list");
  const cartJobPanel = byId("cart-job-panel");
  const cartBack = byId("cart-back");
  const clearCart = byId("clear-cart");
  const downloadCartJob = byId("download-cart-job");
  const orderDialog = byId("order-dialog");
  const orderStatus = byId("order-status");
  const total = byId("order-total");
  const resetButton = byId("reset-order");
  const downloadButton = byId("download-order");
  const passwordDialog = byId("password-dialog");
  const passwordForm = byId("password-form");
  const passwordInput = byId("admin-password");
  const passwordStatus = byId("password-status");
  const passwordSubmit = byId("password-submit");

  let client;
  let loggedIn = false;
  let connected = false;
  let stopConnection;
  let order;
  let cart;
  let cartJob;
  let passwordAction;
  let cartToDelete;
  let maxQuantity;
  const counters = new Map();

  for (const size of sizes) {
    const field = byId("size-template").content.firstElementChild.cloneNode(true);
    const label = field.querySelector("label");
    const input = field.querySelector("input");
    const minus = field.querySelector(".size-minus");
    const plus = field.querySelector(".size-plus");

    input.id = "quantity-" + size;
    label.htmlFor = input.id;
    label.textContent = size;
    minus.setAttribute("aria-label", "Kurangkan saiz " + size);
    plus.setAttribute("aria-label", "Tambah saiz " + size);
    minus.addEventListener("click", () => saveQuantity(size, -1, true));
    plus.addEventListener("click", () => saveQuantity(size, 1, true));
    const counter = { input, minus, plus, displayed: 0 };
    function commit() {
      if (input.disabled || !order) return;
      const value = input.value === "" ? 0 : input.valueAsNumber;
      if (!Number.isInteger(value) || value < 0 || value > maxQuantity) {
        counter.displayed = order.entry.quantities[size] ?? 0;
        input.value = String(counter.displayed);
        setStatus(orderStatus, "Masukkan kuantiti nombor bulat yang sah.", true);
        return;
      }
      if (value !== counter.displayed) {
        counter.displayed = value;
        saveQuantity(size, value, false);
      }
    }
    input.addEventListener("change", commit);
    input.addEventListener("blur", commit);
    input.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      commit();
      input.blur();
    });
    counters.set(size, counter);
    byId("size-grid").append(field);
  }

  function setStatus(element, message, isError = false) {
    element.textContent = message;
    element.hidden = !message;
    element.toggleAttribute("data-error", isError);
  }

  function updateAdminButtons() {
    adminButton.textContent = loggedIn ? "Admin Logout" : "Admin Login";
    orderButton.hidden = !loggedIn;
    cartButton.hidden = !loggedIn;
    setCatalogAdminMode(loggedIn);
  }

  async function orderKey(identity) {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(identity));
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  }

  function watchCartEntry(jobs, job, entry) {
    // Typing quantities before the image exists uses a stable job/type key.
    // Published image-based orders keep their existing key and quantities.
    const identities = [JSON.stringify([job.design.name, entry.variant.id])];
    if (entry.variant.image) identities.push(entry.variant.image);
    const sources = identities.map(() => ({ ready: false }));

    function refresh() {
      entry.ready = sources.every((source) => source.ready);
      entry.failed = sources.some((source) => source.failed);
      if (entry.ready && !entry.failed) {
        const selected = sources.find((source) => source.exists) ?? sources.at(-1);
        entry.key = selected.key;
        entry.keys = sources.map((source) => source.key);
        entry.quantities = selected.quantities;
        entry.quantity = sizes.reduce((sum, size) => sum + (entry.quantities[size] ?? 0), 0);
      }
      renderCart();
      if (order?.entry === entry) renderOrder();
    }

    for (const [index, source] of sources.entries()) {
      const fail = () => {
        if (cart !== jobs) return;
        source.ready = true;
        source.failed = true;
        refresh();
      };
      orderKey(identities[index]).then((key) => {
        if (cart !== jobs) return;
        source.key = key;
        const unsubscribe = client.watchOrder(key, (quantities, exists) => {
          if (cart !== jobs) return;
          Object.assign(source, { quantities, exists, ready: true, failed: false });
          refresh();
        }, fail);
        entry.unsubscribes.push(unsubscribe);
      }).catch(fail);
    }
  }

  function renderCart() {
    if (!cart) return;
    let jobCount = 0;
    let quantity = 0;

    for (const job of cart) {
      job.active = job.entries.filter((entry) => entry.quantity > 0);
      job.quantity = job.active.reduce((sum, entry) => sum + entry.quantity, 0);
      job.row.hidden = !job.active.length;
      job.remove.disabled = !connected || !job.active.length || job.entries.some((entry) => !entry.ready || entry.failed);
      job.label.textContent = job.quantity + " helai";
      job.detail.textContent = job.active.length + " jenis baju";
      if (job.active.length) jobCount += 1;
      quantity += job.quantity;
      for (const entry of job.entries) {
        entry.row.hidden = entry.quantity === 0;
        entry.label.textContent = entry.quantity + " helai";
      }
    }

    cartCount.textContent = String(jobCount);
    cartCount.hidden = jobCount === 0;

    const entries = (cartJob ? [cartJob] : cart).flatMap((job) => job.entries);
    const loading = entries.some((entry) => !entry.ready);
    const failed = entries.some((entry) => entry.failed);
    const status = byId("cart-status");
    if (cartJob?.exportError) setStatus(status, cartJob.exportError, true);
    else if (cartJob?.exporting) setStatus(status, "Menjana Excel…");
    else if (!connected) setStatus(status, "Menunggu sambungan Firebase…");
    else if (loading) setStatus(status, "Memuatkan cart…");
    else if (failed) setStatus(status, "Ada order yang tak dapat dibaca.", true);
    else if (cartJob && !cartJob.active.length) setStatus(status, "Job ini belum ada kuantiti.");
    else setStatus(status, jobCount ? "" : "Belum ada kuantiti dalam cart.");

    byId("cart-summary").textContent = cartJob
      ? cartJob.active.length + " jenis baju · " + cartJob.quantity + " helai"
      : jobCount ? jobCount + " job · " + quantity + " helai" : "";
    downloadCartJob.disabled = !connected || loading || failed || !cartJob?.active.length || cartJob.exporting;
    clearCart.disabled = !connected || !!cartJob || loading || failed || jobCount === 0;
  }

  function showCartJob(job) {
    cartJob = job;
    byId("cart-title").textContent = job?.design.name ?? "Cart";
    cartList.hidden = !!job;
    byId("cart-list-actions").hidden = !!job;
    cartJobPanel.hidden = !job;
    cartJobList.replaceChildren(...(job?.entries.map((entry) => entry.row) ?? []));
    renderCart();
    if (job) cartBack.focus();
  }

  function watchCart() {
    const template = byId("cart-template").content.firstElementChild;
    const jobs = (window.CATALOG?.designs ?? []).map((design) => {
      const row = document.createElement("div");
      row.className = "cart-job-row";
      const open = template.cloneNode(true);
      open.hidden = false;
      open.querySelector(".cart-name").textContent = design.name;
      const remove = byId("cart-delete-template").content.firstElementChild.cloneNode(true);
      remove.setAttribute("aria-label", "Padam " + design.name + " dari Cart");
      remove.title = "Padam " + design.name;
      const job = {
        design, row, open, remove, label: open.querySelector(".cart-quantity"),
        detail: open.querySelector(".cart-shirt-type"), entries: [],
      };
      open.addEventListener("click", () => showCartJob(job));
      remove.addEventListener("click", () => openPasswordPrompt("delete-cart-job", job));
      row.append(open, remove);

      for (const variant of designVariants(design)) {
        const typeRow = template.cloneNode(true);
        typeRow.querySelector(".cart-name").textContent = variant.label;
        typeRow.querySelector(".cart-shirt-type").remove();
        const entry = {
          variant, row: typeRow, label: typeRow.querySelector(".cart-quantity"),
          quantities: {}, quantity: 0, ready: false, failed: false, unsubscribes: [],
        };
        typeRow.addEventListener("click", () => openOrder(job, entry));
        job.entries.push(entry);
      }
      return job;
    });

    cart = jobs;
    cartList.replaceChildren(...jobs.map((job) => job.row));
    showCartJob(undefined);

    for (const job of jobs) {
      for (const entry of job.entries) watchCartEntry(jobs, job, entry);
    }
  }

  function stopCart() {
    for (const job of cart ?? []) {
      for (const entry of job.entries) {
        for (const unsubscribe of entry.unsubscribes) unsubscribe();
      }
    }
    cart = undefined;
    cartJob = undefined;
    cartCount.hidden = true;
    cartList.replaceChildren();
    cartJobList.replaceChildren();
  }

  cartButton.addEventListener("click", () => {
    if (!loggedIn) return;
    showCartJob(undefined);
    cartDialog.showModal();
  });

  cartBack.addEventListener("click", () => {
    const previous = cartJob;
    showCartJob(undefined);
    if (previous && !previous.row.hidden) previous.open.focus();
  });

  clearCart.addEventListener("click", () => openPasswordPrompt("clear-cart"));

  downloadCartJob.addEventListener("click", async () => {
    if (!cartJob || downloadCartJob.disabled) return;
    const job = cartJob;
    const orders = job.active.map(({variant, quantities}) => ({
      shirtType: variant.label, image: variant.image,
      rows: sizes.map((size) => [size, quantities[size] ?? 0]),
    }));
    job.exportError = "";
    job.exporting = true;
    renderCart();

    try {
      const { downloadCartSizingWorkbook } = await import("./order-excel.js?v=7");
      await downloadCartSizingWorkbook(job.design.name, orders);
    } catch {
      job.exportError = "Excel tak dapat dijana. Pastikan gambar bagi setiap jenis boleh dimuatkan.";
    } finally {
      job.exporting = false;
      renderCart();
    }
  });

  function openPasswordPrompt(action, job) {
    passwordAction = action;
    cartToDelete = job;
    const description = byId("password-description");
    let title = "Admin Login";
    let confirmation = "Login";
    let message = "";

    if (action === "reset") {
      title = "Reset order";
      confirmation = "Reset kuantiti";
      message = "Kosongkan semua kuantiti untuk " + order.jobName + " (" + order.shirtType + ").";
    } else if (action === "delete-cart-job") {
      title = "Padam job dari Cart?";
      confirmation = "Padam job";
      message = "Semua kuantiti untuk " + job.design.name + " akan dikosongkan.";
    } else if (action === "clear-cart") {
      title = "Kosongkan semua Cart?";
      confirmation = "Padam semua job";
      message = "Semua kuantiti untuk job dalam Cart akan dikosongkan.";
    }

    byId("password-title").textContent = title;
    description.textContent = message;
    description.hidden = !message;
    byId("password-cancel").hidden = action === "login";
    passwordSubmit.textContent = confirmation;
    passwordInput.value = "";
    setStatus(passwordStatus, "");
    passwordDialog.showModal();
  }

  function renderOrder() {
    if (!order) return;
    const { entry } = order;
    const editable = entry.ready && !entry.failed && connected;
    let sum = 0;
    for (const [size, counter] of counters) {
      const quantity = entry.quantities[size] ?? 0;
      sum += quantity;
      if (document.activeElement !== counter.input || !editable) {
        counter.input.value = String(quantity);
        counter.displayed = quantity;
      }
      counter.input.disabled = !editable;
      counter.input.max = maxQuantity;
      counter.minus.disabled = !editable || quantity === 0;
      counter.plus.disabled = !editable || quantity >= maxQuantity;
    }
    total.textContent = String(sum);
    resetButton.disabled = !editable || order.pending > 0 || sum === 0;
    downloadButton.disabled = !editable || order.pending > 0 || order.exporting;

    if (order.error) setStatus(orderStatus, order.error, true);
    else if (entry.failed) setStatus(orderStatus, "Order tak dapat dibaca. Semak akses Firebase untuk admin.", true);
    else if (order.pending > 0) setStatus(orderStatus, "Menyimpan perubahan…");
    else if (!connected) setStatus(orderStatus, "Menunggu sambungan Firebase…");
    else if (!entry.ready) setStatus(orderStatus, "Memuatkan senarai saiz…");
    else setStatus(orderStatus, "Disimpan di Firebase.");
  }

  async function saveQuantity(size, value, isDelta) {
    const selected = order;
    if (!loggedIn || !selected?.entry.key || selected.entry.failed || !connected) return;

    selected.pending += 1;
    selected.error = "";
    renderOrder();
    try {
      await client.saveSize(selected.entry.key, selected.jobName, size, value, isDelta);
    } catch {
      if (!isDelta && order === selected) counters.get(size).input.value = String(selected.entry.quantities[size] ?? 0);
      selected.error = "Kuantiti tak dapat disimpan. Cuba lagi.";
    } finally {
      selected.pending -= 1;
      if (order === selected) renderOrder();
    }
  }

  adminButton.addEventListener("click", async () => {
    if (!loggedIn) {
      openPasswordPrompt("login");
      return;
    }
    adminButton.disabled = true;
    try {
      await client.logout();
      loggedIn = false;
      connected = false;
      stopConnection?.();
      stopCart();
      updateAdminButtons();
    } finally {
      adminButton.disabled = false;
    }
  });

  passwordForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (passwordSubmit.disabled) return;
    if (!config?.firebase?.apiKey || !config.firebase.databaseURL || !config.adminUid || !config.adminEmail) {
      setStatus(passwordStatus, "Sambungan Firebase katalog belum disediakan.", true);
      return;
    }

    passwordSubmit.disabled = true;
    const password = passwordInput.value;
    passwordInput.value = "";
    setStatus(passwordStatus, "Mengesahkan kata laluan…");

    try {
      if (passwordAction === "login") {
        if (!client) {
          const firebase = await import("./order-firebase.js?v=7");
          maxQuantity = firebase.MAX_QUANTITY;
          client = firebase.connectOrders(config);
        }
        await client.login(password);
        loggedIn = true;
        updateAdminButtons();
        stopConnection = client.watchConnection((online) => {
          connected = online;
          renderOrder();
          renderCart();
        });
        watchCart();
      } else if (passwordAction === "delete-cart-job" || passwordAction === "clear-cart") {
        const affected = passwordAction === "clear-cart" ? cart : [cartToDelete];
        const entries = (affected ?? []).flatMap((job) => job.entries);
        if (!connected || !entries.length || entries.some((entry) => !entry.key || !entry.ready || entry.failed)) {
          setStatus(passwordStatus, "Tunggu sehingga data Cart selesai dimuatkan.", true);
          return;
        }
        await client.resetOrders(entries.flatMap((entry) => entry.keys), password);
      } else {
        if (!order?.entry.key || order.entry.failed || !connected || order.pending) {
          setStatus(passwordStatus, "Tunggu sambungan dan simpanan selesai dahulu.", true);
          return;
        }
        await client.resetOrders(order.entry.keys, password);
        order.error = "";
        renderOrder();
      }
      passwordDialog.close();
    } catch (error) {
      const badPassword = [
        "auth/invalid-credential", "auth/wrong-password", "auth/invalid-login-credentials",
      ].includes(error.code);
      const message = badPassword
        ? "Kata laluan salah."
        : "Tindakan tak berjaya. Semak sambungan Firebase atau cuba lagi.";
      setStatus(passwordStatus, message, true);
      passwordInput.focus();
    } finally {
      passwordSubmit.disabled = false;
    }
  });

  function openOrder(job, entry) {
    if (!loggedIn || !entry || orderDialog.open) return;
    const jobName = job.design.name;
    const shirtType = entry.variant.label;
    order = { entry, jobName, shirtType, pending: 0 };
    byId("order-job").textContent = jobName;
    byId("order-shirt-type").textContent = shirtType;
    renderOrder();
    orderDialog.showModal();
  }

  orderButton.addEventListener("click", () => {
    if (!catalogSelection) return;
    const { design, variant } = catalogSelection;
    const job = cart?.find((item) => item.design === design);
    openOrder(job, job?.entries.find((entry) => entry.variant.id === variant.id));
  });

  orderDialog.addEventListener("close", () => {
    if (orderDialog.open) return;
    order = undefined;
  });

  resetButton.addEventListener("click", () => openPasswordPrompt("reset"));
  downloadButton.addEventListener("click", async () => {
    if (!order?.entry.key || order.entry.failed || !connected || order.pending) return;
    const selected = order;
    const rows = sizes.map((size) => [size, selected.entry.quantities[size] ?? 0]);
    selected.exporting = true;
    selected.error = "";
    renderOrder();
    try {
      const { downloadSizingWorkbook } = await import("./order-excel.js?v=7");
      if (order !== selected) return;
      await downloadSizingWorkbook(selected.jobName, rows, selected.entry.variant.image, selected.shirtType);
    } catch {
      selected.error = "Excel tak dapat dijana. Pastikan gambar design boleh dimuatkan.";
    } finally {
      selected.exporting = false;
      if (order === selected) renderOrder();
    }
  });

  for (const button of document.querySelectorAll("[data-close-dialog]")) {
    button.addEventListener("click", () => {
      const target = byId(button.dataset.closeDialog);
      if (target !== passwordDialog || !passwordSubmit.disabled) target.close();
    });
  }

  passwordDialog.addEventListener("cancel", (event) => {
    if (passwordSubmit.disabled) event.preventDefault();
  });

  adminButton.hidden = false;
})();
