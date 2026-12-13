(() => {
  'use strict';

  const POLL_INTERVAL_MS = 3000;
  const HISTORY_LIMIT = 50;
  const TYPING_TIMEOUT_MS = 30000;

  // MOCK: 后端接口尚未就绪时使用的本地演示数据；对接真实后端后可删去此处及下方 // MOCK 分支
  const MOCK_INITIAL_MESSAGES = [
    { id: 'mock-1', role: 'her', text: '嗯？又回来啦。', time: '22:30' },
    { id: 'mock-2', role: 'me', text: '今天有点累。', time: '22:31' },
  ];
  const MOCK_REPLIES = [
    '水里很安静，先靠着休息一会儿吧。',
    '我在听呢，今天发生什么事了？',
    '慢慢说就好，不用着急。',
    '泡泡都浮上来了，心情有没有好一点？',
  ];

  function formatNowTime() {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  function initWhaleChat() {
    const root = document.getElementById('whale-chat');
    const messagesEl = document.getElementById('whale-chat-messages');
    const emptyEl = document.getElementById('whale-chat-empty');
    const typingEl = document.getElementById('whale-chat-typing');
    const statusEl = document.getElementById('whale-chat-status');
    const toggleBtn = document.getElementById('whale-chat-toggle');
    const toggleLabel = document.getElementById('whale-chat-toggle-label');
    const formEl = document.getElementById('whale-chat-form');
    const inputEl = document.getElementById('whale-chat-input');
    const sendBtn = document.getElementById('whale-chat-send');

    if (!root || !messagesEl || !typingEl || !toggleBtn || !formEl || !inputEl || !sendBtn) {
      return;
    }

    const renderedIds = new Set();
    // 记录本地乐观插入的自己消息，待轮询返回真实 id 时原地去重对齐
    const optimisticQueue = [];
    let lastMessageId = null;
    let isCollapsed = root.getAttribute('data-collapsed') === 'true';
    let isSending = false;
    let isComposing = false;
    let useMock = false;
    let pollTimerId = null;
    let typingTimerId = null;
    let mockReplyIndex = 0;

    function isNearBottom() {
      const gap = messagesEl.scrollHeight - messagesEl.scrollTop - messagesEl.clientHeight;
      return gap <= 48;
    }

    function scrollToBottom() {
      messagesEl.scrollTop = messagesEl.scrollHeight;
    }

    function updateEmptyState() {
      if (!emptyEl) return;
      const hasMessages = messagesEl.querySelector('.whale-chat__row') !== null;
      emptyEl.hidden = hasMessages;
    }

    function updateSendButton() {
      const hasText = inputEl.value.trim().length > 0;
      sendBtn.disabled = isSending || !hasText;
    }

    // 通过 rows 属性自增行高（不写 element.style，保持对严格 style-src 'self' CSP 的完全兼容）
    function syncInputRows() {
      const value = inputEl.value;
      if (!value) {
        inputEl.rows = 1;
        return;
      }
      const lineCount = value.split('\n').length;
      const approxWrapped = Math.ceil(value.length / 22);
      inputEl.rows = Math.max(1, Math.min(4, Math.max(lineCount, approxWrapped)));
    }

    function setCollapsed(nextCollapsed) {
      isCollapsed = Boolean(nextCollapsed);
      root.setAttribute('data-collapsed', isCollapsed ? 'true' : 'false');
      toggleBtn.setAttribute('aria-expanded', isCollapsed ? 'false' : 'true');
      toggleBtn.setAttribute('title', isCollapsed ? '展开消息列表' : '收起消息列表');
      if (toggleLabel) {
        toggleLabel.textContent = isCollapsed ? '展开' : '收起';
      }
      if (!isCollapsed) {
        scrollToBottom();
      }
    }

    // 临时提示（不写进消息记录）
    function showHint(text) {
      const el = document.createElement('div');
      el.className = 'whale-chat__hint';
      el.textContent = text;
      messagesEl.appendChild(el);
      if (!isCollapsed) scrollToBottom();
      setTimeout(() => {
        el.classList.add('is-fading');
        setTimeout(() => el.remove(), 400);
      }, 2600);
    }

    function setTyping(visible) {
      if (typingTimerId !== null) {
        clearTimeout(typingTimerId);
        typingTimerId = null;
      }
      typingEl.hidden = !visible;
      if (statusEl) {
        statusEl.textContent = visible ? '对方正在输入…' : '';
      }
      if (visible) {
        typingTimerId = setTimeout(() => {
          setTyping(false);
        }, TYPING_TIMEOUT_MS);
        if (!isCollapsed) {
          scrollToBottom();
        }
      }
    }

    function createMessageRow(msg) {
      const role = msg.role === 'me' ? 'me' : 'her';
      const row = document.createElement('div');
      row.className = `whale-chat__row whale-chat__row--${role}`;
      if (msg.id !== undefined && msg.id !== null) {
        row.setAttribute('data-id', String(msg.id));
      }

      const bubble = document.createElement('div');
      bubble.className = 'whale-chat__bubble';
      bubble.textContent = typeof msg.text === 'string' ? msg.text : String(msg.text ?? '');

      const time = document.createElement('span');
      time.className = 'whale-chat__time';
      time.textContent = typeof msg.time === 'string' && msg.time ? msg.time : formatNowTime();

      row.appendChild(bubble);
      row.appendChild(time);
      return row;
    }

    function appendMessage(msg, options = {}) {
      if (!msg || typeof msg.text !== 'string') return false;
      const idStr = msg.id !== undefined && msg.id !== null ? String(msg.id) : '';

      if (idStr && renderedIds.has(idStr)) {
        return false;
      }

      // 若轮询拉回了刚发送的自己消息，替换掉临时乐观节点以避免重复气泡
      if (!options.optimistic && msg.role === 'me' && optimisticQueue.length > 0) {
        const matchIdx = optimisticQueue.findIndex((item) => item.text === msg.text);
        if (matchIdx !== -1) {
          const [matched] = optimisticQueue.splice(matchIdx, 1);
          if (idStr) {
            renderedIds.add(idStr);
            matched.row.setAttribute('data-id', idStr);
            lastMessageId = idStr;
          }
          if (msg.time) {
            const timeNode = matched.row.querySelector('.whale-chat__time');
            if (timeNode) timeNode.textContent = msg.time;
          }
          return false;
        }
      }

      const shouldStickBottom = options.forceScroll || isNearBottom();
      const row = createMessageRow(msg);
      messagesEl.insertBefore(row, typingEl);

      if (idStr && !options.optimistic) {
        renderedIds.add(idStr);
        lastMessageId = idStr;
      } else if (options.optimistic) {
        optimisticQueue.push({ text: msg.text, row });
      }

      if (msg.role === 'her') {
        setTyping(false);
      }

      updateEmptyState();
      if (shouldStickBottom && !isCollapsed) {
        scrollToBottom();
      }
      return true;
    }

    function applyMessagesBatch(messages, forceScroll = false) {
      if (!Array.isArray(messages)) return;
      for (const msg of messages) {
        appendMessage(msg, { forceScroll });
      }
    }

    async function fetchJson(url, options) {
      const response = await fetch(url, options);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      return response.json();
    }

    function scheduleNextPoll() {
      if (useMock) return;
      if (pollTimerId !== null) {
        clearTimeout(pollTimerId);
      }
      pollTimerId = setTimeout(pollNewMessages, POLL_INTERVAL_MS);
    }

    async function loadInitialHistory() {
      try {
        const data = await fetchJson(`/api/messages?limit=${HISTORY_LIMIT}`, {
          method: 'GET',
          cache: 'no-store',
        });
        if (!data || !Array.isArray(data.messages)) {
          throw new Error('Invalid /api/messages response');
        }
        applyMessagesBatch(data.messages, true);
        scheduleNextPoll();
      } catch (_err) {
        // MOCK: 接口未就绪或直接以 file:// 打开时，回退到本地演示数据
        useMock = true;
        applyMessagesBatch(MOCK_INITIAL_MESSAGES, true);
      }
    }

    async function pollNewMessages() {
      if (useMock) return;
      try {
        const query = lastMessageId
          ? `/api/messages?after=${encodeURIComponent(lastMessageId)}`
          : `/api/messages?limit=${HISTORY_LIMIT}`;
        const data = await fetchJson(query, {
          method: 'GET',
          cache: 'no-store',
        });
        if (data && Array.isArray(data.messages) && data.messages.length > 0) {
          applyMessagesBatch(data.messages, false);
        }
      } catch (_err) {
        // 轮询偶发失败时不中断定时器，等待下一周期重试
      } finally {
        scheduleNextPoll();
      }
    }

    async function sendMessage() {
      const rawText = inputEl.value;
      const text = rawText.trim();
      if (!text || isSending) return;

      isSending = true;
      updateSendButton();

      const nowTime = formatNowTime();
      inputEl.value = '';
      syncInputRows();

      if (isCollapsed) {
        setCollapsed(false);
      }

      if (useMock) {
        // MOCK: 本地演示发送与延迟回复
        appendMessage({ id: `mock-me-${Date.now()}`, role: 'me', text, time: nowTime }, { forceScroll: true });
        isSending = false;
        updateSendButton();
        setTyping(true);

        setTimeout(() => {
          const replyText = MOCK_REPLIES[mockReplyIndex % MOCK_REPLIES.length];
          mockReplyIndex += 1;
          appendMessage(
            { id: `mock-her-${Date.now()}`, role: 'her', text: replyText, time: formatNowTime() },
            { forceScroll: true }
          );
        }, 900);
        return;
      }

      appendMessage({ role: 'me', text, time: nowTime }, { optimistic: true, forceScroll: true });
      setTyping(true);

      try {
        const result = await fetchJson('/api/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text }),
        });
        if (!result || result.ok !== true) {
          throw new Error('Send rejected');
        }
        if (result.silent) { setTyping(false); showHint('她没说话'); return; }
          // 立即触发一次短延迟轮询，尽快拿到她的新回复
        if (pollTimerId !== null) clearTimeout(pollTimerId);
        pollTimerId = setTimeout(pollNewMessages, 400);
      } catch (_err) {
        // MOCK: 若发送时才发现后端未启动（例如运行在静态 server.cjs 下），降级为演示模式
        useMock = true;
        setTyping(true);
        setTimeout(() => {
          const replyText = MOCK_REPLIES[mockReplyIndex % MOCK_REPLIES.length];
          mockReplyIndex += 1;
          appendMessage(
            { id: `mock-her-${Date.now()}`, role: 'her', text: replyText, time: formatNowTime() },
            { forceScroll: true }
          );
        }, 900);
      } finally {
        isSending = false;
        updateSendButton();
      }
    }

    toggleBtn.addEventListener('click', () => {
      setCollapsed(!isCollapsed);
    });

    inputEl.addEventListener('compositionstart', () => {
      isComposing = true;
    });

    inputEl.addEventListener('compositionend', () => {
      isComposing = false;
      updateSendButton();
      syncInputRows();
    });

    inputEl.addEventListener('input', () => {
      updateSendButton();
      syncInputRows();
    });

    inputEl.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !event.shiftKey) {
        // 中文输入法选词按 Enter 时不触发发送
        if (isComposing || event.isComposing || event.keyCode === 229) {
          return;
        }
        event.preventDefault();
        sendMessage();
      }
    });

    formEl.addEventListener('submit', (event) => {
      event.preventDefault();
      sendMessage();
    });

    updateEmptyState();
    updateSendButton();
    syncInputRows();
    loadInitialHistory();

    // 可选外部控制入口，方便后续与 stage.js 联动
    window.WhaleChat = {
      setTyping,
      setCollapsed,
      refresh: pollNewMessages,
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initWhaleChat, { once: true });
  } else {
    initWhaleChat();
  }
})();
