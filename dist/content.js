// Reddit Post Deduper Content Script

(function () {
  const processedPosts = new WeakSet();
  console.log("Reddit Enhancer: Content script loaded");

  function normalizeTitle(title) {
    return title
      .toLowerCase()
      .replace(/[^\w\s]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function parseUpvotes(post) {
    const scoreElement =
      post.querySelector('[id^="vote-arrows"]') ||
      post.querySelector('[data-testid="vote-arrows"]') ||
      post.querySelector('[data-click-id="score"]');

    console.log("Score element for post:", post.querySelector("h3")?.innerText, scoreElement);

    if (!scoreElement) return 0;

    let text = scoreElement.innerText || "0";

    if (text.includes("k")) {
      return parseFloat(text) * 1000;
    }

    if (text.includes("m")) {
      return parseFloat(text) * 1000000;
    }

    const value = parseInt(text.replace(/[^\d]/g, ""));

    return isNaN(value) ? 0 : value;
  }

  function getPosts() {
    // Try multiple selectors for robustness (Reddit changes HTML frequently)
    const selectors = [
      '[data-testid="post-container"]', // Common in newer layouts
      'article[data-post-id^="t3_"]',    // Based on provided HTML
      'div[data-testid="post-container"]' // Fallback
    ];

    let posts = [];
    for (const selector of selectors) {
      posts = Array.from(document.querySelectorAll(selector));
      if (posts.length > 0) break;
    }

    console.log("Found posts:", posts.length, "using selector:", posts.length > 0 ? selectors.find(s => document.querySelectorAll(s).length > 0) : 'none');
    return posts;
  }

  function extractPostData(post) {
    if (processedPosts.has(post)) return null;

    const title = post.getAttribute("aria-label");

    if (!title) return null;

    const normalized = normalizeTitle(title);

    const upvotes = parseUpvotes(post);

    processedPosts.add(post);

    return {
      element: post,
      title,
      normalized,
      upvotes,
    };
  }

  function addBadge(post, count) {
    console.log(`Adding badge to post: "${post.querySelector("h3")?.innerText}" with ${count} reposts`);
    if (post.querySelector(".reddit-dedupe-badge")) return;

    const badge = document.createElement("div");

    badge.className = "reddit-dedupe-badge";

    badge.innerText = `🔁 ${count} reposts`;

    badge.style.cssText = `
      position:absolute;
      top:6px;
      right:6px;
      background:#ff4500;
      color:white;
      padding:4px 8px;
      font-size:12px;
      border-radius:6px;
      font-weight:bold;
      z-index:9999;
    `;

    post.style.position = "relative";

    post.appendChild(badge);
  }

  function runDeduper() {
    const posts = getPosts();

    const groups = new Map();

    posts.forEach((post) => {
      const data = extractPostData(post);

      if (!data) return;

      if (!groups.has(data.normalized)) {
        groups.set(data.normalized, []);
      }

      groups.get(data.normalized).push(data);
    });

    groups.forEach((group) => {
      if (group.length <= 1) return;

      let best = group[0];

      group.forEach((p) => {
        if (p.upvotes > best.upvotes) {
          best = p;
        }
      });

      group.forEach((p) => {
        if (p === best) return;

        p.element.style.display = "none";
      });

      addBadge(best.element, group.length);
    });
  }

  function runDeduperWithRetry(retries = 5, delay = 1000) {
    const posts = getPosts();
    if (posts.length > 0 || retries <= 0) {
      runDeduper();
      return;
    }
    setTimeout(() => runDeduperWithRetry(retries - 1, delay + 500), delay);
  }

  // Run once initially with retries
  runDeduperWithRetry();

  // Watch for infinite scroll
  const observer = new MutationObserver(() => {
    clearTimeout(window.__redditDeduperTimer);

    window.__redditDeduperTimer = setTimeout(() => {
      runDeduper();
    }, 800);
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true,
  });
})();
