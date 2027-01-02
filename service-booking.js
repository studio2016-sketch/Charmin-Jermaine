(() => {
  const query = new URLSearchParams(location.search);
  const agreementId = /^\/sign\/([^/]+)\/?$/.exec(location.pathname)?.[1] || query.get("agreement") || "";
  const access = new URLSearchParams(location.hash.slice(1)).get("access") || query.get("access") || "";
  query.delete("access");
  history.replaceState(null, "", location.pathname + (query.size ? "?" + query : ""));

  const title = document.getElementById("title");
  const amount = document.getElementById("amount");
  const message = document.getElementById("state");
  const button = document.getElementById("open");
  const container = document.getElementById("checkout");
  let session = null;
  let busy = false;
  let signedInBrowser = false;
  let recheck = 0;
  let poll = null;

  function show(text, label, action) {
    message.textContent = text;
    button.hidden = !label;
    button.textContent = label || "";
    button.onclick = action || null;
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = src;
      script.onload = resolve;
      script.onerror = () => { script.remove(); reject(new Error("Provider unavailable")); };
      document.head.append(script);
    });
  }

  async function request(action) {
    const response = await fetch("/api/service-booking", {
      method:"POST", cache:"no-store", credentials:"same-origin", redirect:"error",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify({agreementId, access, ...(action ? {action} : {})})
    });
    if (!response.ok) throw new Error("Booking unavailable");
    const data = await response.json();
    const result = action ? data.agreement : data.booking;
    if (!data.ok || result?.agreementId !== agreementId || result.brandId !== "charminJermaine" ||
        result.mode !== "TEST") throw new Error("Booking unavailable");
    return result;
  }

  async function sign(url) {
    if (busy) return;
    busy = true;
    button.disabled = true;
    try {
      if (!window.SignWellEmbed) await loadScript("https://static.signwell.com/assets/embedded.js");
      new window.SignWellEmbed({
        url, allowRedirect:false, events:{
          completed:() => {
            signedInBrowser = true;
            recheck = 0;
            queueMicrotask(review);
          },
          error:() => show("Signing could not load.", "Retry agreement", review)
        }
      }).open();
    } catch {
      show("Signing could not load.", "Retry agreement", review);
    } finally {
      busy = false;
      button.disabled = false;
    }
  }

  async function review() {
    if (busy) return;
    clearTimeout(poll);
    busy = true;
    button.disabled = true;
    try {
      const agreement = await request("agreement");
      title.textContent = agreement.title;
      if (agreement.state === "SIGNED") {
        show("WGOS verified your signed agreement.", "View booking payment", pay);
      } else if (agreement.state === "VERIFYING" || (signedInBrowser && agreement.state === "READY_TO_SIGN")) {
        show("Your signature was submitted. Waiting for WGOS to verify it.", "Check signature status", review);
        if (++recheck <= 8) poll = setTimeout(review, 2500);
      } else if (agreement.state === "READY_TO_SIGN") {
        show("Review and sign your agreement to continue to payment.", "Review and sign", () => sign(agreement.signingUrl));
      } else {
        show("The booking team is preparing your agreement.", "Check agreement", review);
      }
    } catch {
      show("We couldn’t open this agreement. Reopen your private link or contact the booking team.", "Try again", review);
    } finally {
      busy = false;
      button.disabled = false;
    }
  }

  async function pay() {
    if (busy) return;
    busy = true;
    button.disabled = true;
    try {
      const b = await request();
      const money = new Intl.NumberFormat("en-US",{style:"currency",currency:b.currency}).format(b.amountMinor / 100);
      amount.textContent = (b.paymentKind === "DEPOSIT" ? "Booking deposit" : "Booking payment") + " · " + money;
      if (b.state !== "PAYMENT_OPEN" && session) { session.destroy(); session = null; }
      if (b.state === "PAYMENT_RECORDED") {
        if (b.bookingConfirmed) {
          show("The booking team confirmed the engagement in your signed test agreement.");
        } else {
          show("WGOS recorded your test payment. Booking confirmation is pending.", "Check booking confirmation", pay);
        }
      } else if (b.state === "PAYMENT_PROCESSING") {
        show("Payment submitted. WGOS is verifying your receipt.", "Check receipt", pay);
      } else if (b.state === "REVIEW_REQUIRED") {
        show("This payment link needs review. Please contact the booking team.");
      } else if (b.state === "PAYMENT_OPEN" && b.embeddedCheckout) {
        if (!session) {
          if (!window.Stripe) await loadScript("https://js.stripe.com/dahlia/stripe.js");
          const stripe = window.Stripe(b.embeddedCheckout.publishableKey);
          const checkout = await stripe.createEmbeddedCheckoutPage({
            fetchClientSecret:async () => b.embeddedCheckout.clientSecret,
            onComplete:() => { show("Payment submitted. WGOS is verifying your receipt.", "Check receipt", pay); }
          });
          checkout.mount(container);
          session = checkout;
        }
        show("Use test card details for this sandbox payment.");
      } else throw new Error("Payment unavailable");
    } catch {
      show("We couldn’t open your payment. Please try again or contact the booking team.", "Retry payment", pay);
    } finally {
      busy = false;
      button.disabled = false;
    }
  }

  if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(agreementId) ||
      !/^[A-Za-z0-9_-]{43}$/.test(access) || !/^(?:charmin-jermaine-|charmin-jerma-git-)[a-z0-9-]+\.vercel\.app$/.test(location.hostname)) {
    show("Reopen the private staging link from the booking team.");
  } else {
    review();
  }
})();
