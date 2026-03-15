(() => {
  const DUPLICATE_BADGE = '🔁';
  const PROFILE_BADGE = '💎';
  const PROFILE_LINK_PATTERNS = [
    /onlyfans\.com/i,
    /fansly\.com/i,
    /linktr\.ee/i,
  ];

  const authorCache = new Map(); // username -> { hasLink: bool, checked: bool }

  function createStyles() {
    const css = `
      .reddit-enhancer-badge {
        display: inline-block;
        margin-left: 6px;
        font-size: 14px;
        line-height: 1;
      }
    `;
    const style = document.createElement('style');
    style.textContent = css;
    document.head.appendChild(style);
  }

  function addBadge(postEl, emoji, title) {
    if (!postEl) return;
    if (postEl.querySelector(`.reddit-enhancer-badge[title="${title}"]`)) return;
    const badge = document.createElement('span');
    badge.className = 'reddit-enhancer-badge';
    badge.title = title;
    badge.textContent = emoji;
    const target = postEl.querySelector('h3') || postEl;
    target.appendChild(badge);
  }

  function parseNumber(text) {
    if (!text) return 0;
    const num = parseFloat(text.replace(/[^\d.]/g, '')) || 0;
    return num;
  }

  function getPopularity(postEl) {
    const commentsLink = postEl.querySelector('a[data-click-id="comments"]');
    if (commentsLink) {
      return parseNumber(commentsLink.textContent);
    }
    return 0;
  }

  function getPostKey(postEl) {
    const commentsLink = postEl.querySelector('a[data-click-id="comments"]');
    if (commentsLink && commentsLink.href) return commentsLink.href;
    const bodyLink = postEl.querySelector('a[data-click-id="body"]');
    if (bodyLink && bodyLink.href) return bodyLink.href;
    return null;
  }

  function getAuthorFromPost(postEl) {
    const authorLink = postEl.querySelector('a[href*="/user/"]');
    if (!authorLink) return null;
    const match = authorLink.href.match(/\/user\/([^/]+)/);
    return match ? match[1] : null;
  }

  async function fetchAuthorHasLink(username) {
    if (!username) return false;
    if (authorCache.has(username)) {
      return authorCache.get(username).hasLink;
    }

    authorCache.set(username, { checked: false, hasLink: false });
    try {
      const res = await fetch(`https://www.reddit.com/user/${username}/about.json`, {
        credentials: 'include',
      });
      if (!res.ok) {
        return false;
      }
      const data = await res.json();
      const maybeUrls = [];
      if (data.data && data.data.subreddit && data.data.subreddit.url_overridden_by_dest) {
        maybeUrls.push(data.data.subreddit.url_overridden_by_dest);
      }
      if (data.data && data.data.external_url) {
        maybeUrls.push(data.data.external_url);
      }

      const hasLink = maybeUrls.some((u) =>
        PROFILE_LINK_PATTERNS.some((p) => p.test(u + ''))
      );

      authorCache.set(username, { checked: true, hasLink });
      return hasLink;
    } catch (_) {
      authorCache.set(username, { checked: true, hasLink: false });
      return false;
    }
  }

  function profileHasLink() {
    const header = document.querySelector('header, .ProfileSidebar, .profile-sidebar');
    if (!header) return false;
    const links = Array.from(header.querySelectorAll('a[href]'));
    return links.some((a) => PROFILE_LINK_PATTERNS.some((p) => p.test(a.href)));
  }

  function getProfilePosts() {
    return Array.from(document.querySelectorAll('div[data-testid="post-container"]'));
  }

  async function processPosts() {
    const posts = getProfilePosts();
    if (!posts.length) return;

    const onProfilePage = window.location.pathname.startsWith('/user/');
    const hasProfileLink = onProfilePage ? profileHasLink() : false;

    // remove duplicates only on profile page
    if (onProfilePage) {
      const map = new Map();
      for (const post of posts) {
        const key = getPostKey(post);
        if (!key) continue;
        const pop = getPopularity(post);
        if (!map.has(key) || pop > map.get(key).popularity) {
          map.set(key, { post, popularity: pop });
        }
      }
      const kept = new Set();
      for (const { post } of map.values()) {
        addBadge(post, DUPLICATE_BADGE, 'Most popular duplicate');
        kept.add(post);
      }
      for (const post of posts) {
        if (!kept.has(post)) post.remove();
      }
    }

    // flag posts from authors with OF/Fansly/Linktree
    for (const post of getProfilePosts()) {
      const author = getAuthorFromPost(post);
      if (!author) continue;
      const hasLink = hasProfileLink ? true : await fetchAuthorHasLink(author);
      if (hasLink) {
        addBadge(post, PROFILE_BADGE, 'Creator profile contains OF/Fansly/Linktree');
      }
    }
  }

  function run() {
    createStyles();
    processPosts();

    const observer = new MutationObserver(() => {
      processPosts();
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
    });
  }

  run();
})();