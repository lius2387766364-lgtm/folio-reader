/**
 * Local LeetCode (CN & Global) GraphQL fetcher for Folio Reader.
 * Runs in Electron main process (no CORS issues, zero external npm dependencies).
 */

function toLocalDateKey(tsMs) {
  const d = new Date(tsMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function normalizeCalendarJson(rawCalendar) {
  const out = {};
  if (!rawCalendar) return out;
  let parsed = rawCalendar;
  if (typeof rawCalendar === 'string') {
    try {
      parsed = JSON.parse(rawCalendar);
    } catch {
      return out;
    }
  }
  if (!parsed || typeof parsed !== 'object') return out;
  for (const [secStr, count] of Object.entries(parsed)) {
    const sec = Number(secStr);
    const num = Number(count) || 0;
    if (!Number.isFinite(sec) || num <= 0) continue;
    const key = toLocalDateKey(sec * 1000);
    out[key] = (out[key] || 0) + num;
  }
  return out;
}

async function postGraphql(endpoint, origin, query, variables, operationName) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Referer: `${origin}/`,
        Origin: origin,
      },
      body: JSON.stringify({
        query,
        variables,
        ...(operationName ? { operationName } : {}),
      }),
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const json = await res.json();
    if (json.errors && json.errors.length && !json.data) {
      throw new Error(json.errors[0]?.message || 'GraphQL 错误');
    }
    return json.data || {};
  } finally {
    clearTimeout(timer);
  }
}

async function syncLeetCodeCN(username) {
  const origin = 'https://leetcode.cn';
  const gql = `${origin}/graphql/`;
  const nojGql = `${origin}/graphql/noj-go/`;

  // 1. Profile & solved counts
  const progressQuery = `
    query userProfileUserQuestionProgressV2($userSlug: String!) {
      userProfileUserQuestionProgressV2(userSlug: $userSlug) {
        numAcceptedQuestions {
          count
          difficulty
        }
      }
    }
  `;

  // 2. Submission calendar (noj-go)
  const calendarQuery = `
    query userProfileCalendar($userSlug: String!, $year: Int) {
      userCalendar(userSlug: $userSlug, year: $year) {
        streak
        totalActiveDays
        submissionCalendar
      }
    }
  `;

  // 3. Recent AC submissions (noj-go)
  const recentQuery = `
    query recentAcSubmissions($userSlug: String!) {
      recentACSubmissions(userSlug: $userSlug) {
        submissionId
        submitTime
        question {
          title
          translatedTitle
          titleSlug
          questionFrontendId
        }
      }
    }
  `;

  const [progressRes, calendarRes, recentRes] = await Promise.allSettled([
    postGraphql(gql, origin, progressQuery, { userSlug: username }, 'userProfileUserQuestionProgressV2'),
    postGraphql(nojGql, origin, calendarQuery, { userSlug: username }, 'userProfileCalendar'),
    postGraphql(nojGql, origin, recentQuery, { userSlug: username }, 'recentAcSubmissions'),
  ]);

  const progressData = progressRes.status === 'fulfilled' ? progressRes.value : {};
  const calendarData = calendarRes.status === 'fulfilled' ? calendarRes.value : {};
  const recentData = recentRes.status === 'fulfilled' ? recentRes.value : {};

  if (
    progressRes.status === 'rejected' &&
    calendarRes.status === 'rejected' &&
    recentRes.status === 'rejected'
  ) {
    throw new Error(`连接力扣中国失败：${progressRes.reason?.message || '请检查网络或用户名'}`);
  }

  let easy = 0;
  let medium = 0;
  let hard = 0;
  const acList = progressData?.userProfileUserQuestionProgressV2?.numAcceptedQuestions || [];
  for (const row of acList) {
    const diff = String(row.difficulty || '').toUpperCase();
    const count = Number(row.count) || 0;
    if (diff === 'EASY') easy = count;
    else if (diff === 'MEDIUM') medium = count;
    else if (diff === 'HARD') hard = count;
  }

  const userCal = calendarData?.userCalendar;
  const calendar = normalizeCalendarJson(userCal?.submissionCalendar);
  const streak = Number(userCal?.streak) || 0;
  const activeDays = Number(userCal?.totalActiveDays) || Object.keys(calendar).length;

  const rawSubs = recentData?.recentACSubmissions || [];
  const recentSolved = rawSubs
    .map((item) => {
      const q = item?.question || {};
      const sec = Number(item?.submitTime) || 0;
      const tsMs = sec > 1e12 ? sec : sec * 1000;
      const slug = String(q.titleSlug || '');
      const title = String(q.translatedTitle || q.title || slug || '未命名题目');
      const frontendId = q.questionFrontendId ? String(q.questionFrontendId) : '';
      return {
        id: String(item?.submissionId || `${slug}-${tsMs}`),
        frontendId,
        title: frontendId ? `${frontendId}. ${title}` : title,
        titleSlug: slug,
        timestamp: tsMs,
        dateKey: toLocalDateKey(tsMs),
        url: slug ? `${origin}/problems/${slug}/` : origin,
      };
    })
    .filter((s) => s.timestamp > 0)
    .sort((a, b) => b.timestamp - a.timestamp);

  // Merge recent AC dates into calendar so today's freshly solved problems show immediately
  for (const s of recentSolved) {
    if (!calendar[s.dateKey]) calendar[s.dateKey] = 1;
  }

  const total = easy + medium + hard;
  if (total === 0 && Object.keys(calendar).length === 0 && recentSolved.length === 0) {
    throw new Error(`未找到力扣中国用户「${username}」，请确认个人主页 URL 中的用户名（userSlug）`);
  }

  return {
    username,
    site: 'cn',
    lastSyncedAt: Date.now(),
    profile: {
      easy,
      medium,
      hard,
      total,
      streak,
      activeDays,
    },
    calendar,
    recentSolved,
  };
}

async function syncLeetCodeGlobal(username) {
  const origin = 'https://leetcode.com';
  const gql = `${origin}/graphql`;

  const query = `
    query getUserProfile($username: String!) {
      matchedUser(username: $username) {
        username
        profile {
          realName
        }
        submitStatsGlobal {
          acSubmissionNum {
            difficulty
            count
          }
        }
        userCalendar {
          streak
          totalActiveDays
          submissionCalendar
        }
      }
      recentAcSubmissionList(username: $username, limit: 40) {
        id
        title
        titleSlug
        timestamp
      }
    }
  `;

  const data = await postGraphql(gql, origin, query, { username }, 'getUserProfile');
  const user = data?.matchedUser;
  if (!user) {
    throw new Error(`未找到 LeetCode 国际站用户「${username}」`);
  }

  let easy = 0;
  let medium = 0;
  let hard = 0;
  let total = 0;
  for (const row of user?.submitStatsGlobal?.acSubmissionNum || []) {
    const diff = String(row.difficulty || '').toLowerCase();
    const count = Number(row.count) || 0;
    if (diff === 'easy') easy = count;
    else if (diff === 'medium') medium = count;
    else if (diff === 'hard') hard = count;
    else if (diff === 'all') total = count;
  }
  if (!total) total = easy + medium + hard;

  const calendar = normalizeCalendarJson(user?.userCalendar?.submissionCalendar);
  const streak = Number(user?.userCalendar?.streak) || 0;
  const activeDays = Number(user?.userCalendar?.totalActiveDays) || Object.keys(calendar).length;

  const rawSubs = data?.recentAcSubmissionList || [];
  const recentSolved = rawSubs
    .map((item) => {
      const sec = Number(item?.timestamp) || 0;
      const tsMs = sec > 1e12 ? sec : sec * 1000;
      const slug = String(item?.titleSlug || '');
      return {
        id: String(item?.id || `${slug}-${tsMs}`),
        title: String(item?.title || slug || 'Untitled'),
        titleSlug: slug,
        timestamp: tsMs,
        dateKey: toLocalDateKey(tsMs),
        url: slug ? `${origin}/problems/${slug}/` : origin,
      };
    })
    .filter((s) => s.timestamp > 0)
    .sort((a, b) => b.timestamp - a.timestamp);

  for (const s of recentSolved) {
    if (!calendar[s.dateKey]) calendar[s.dateKey] = 1;
  }

  return {
    username,
    site: 'com',
    lastSyncedAt: Date.now(),
    profile: {
      realName: user?.profile?.realName || undefined,
      easy,
      medium,
      hard,
      total,
      streak,
      activeDays,
    },
    calendar,
    recentSolved,
  };
}

async function syncLeetCode({ username, site = 'cn' }) {
  const cleanUser = String(username || '').trim();
  if (!cleanUser) {
    throw new Error('请先输入力扣用户名');
  }
  // Support pasting full profile URL like https://leetcode.cn/u/xxx/
  const urlMatch = cleanUser.match(/leetcode\.(?:cn|com)\/(?:u|profile)\/([^/?#]+)/i);
  const slug = urlMatch ? urlMatch[1] : cleanUser;
  if (site === 'com') {
    return syncLeetCodeGlobal(slug);
  }
  return syncLeetCodeCN(slug);
}

module.exports = {
  syncLeetCode,
};
