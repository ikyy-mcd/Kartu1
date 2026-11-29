(() => {
  const chat = document.getElementById("chat");
  const composer = document.getElementById("composer");
  const configured = Boolean(window.SUPABASE_URL && window.SUPABASE_ANON_KEY);
  const supabaseClient = configured
    ? window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY)
    : null;
  const answers = [];
  let busy = false;

  const wait = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms));

  document.getElementById("share-link").addEventListener("click", async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title: document.title, url: window.location.href });
      } else {
        await navigator.clipboard.writeText(window.location.href);
        addBubble("Tautan publik kartu berhasil disalin.", "me");
      }
    } catch (error) {
      if (error.name !== "AbortError") {
        addBubble("Tautan kartu: " + window.location.href, "me");
      }
    }
  });

  function addBubble(text, sender = "them") {
    const row = document.createElement("div");
    row.className = `message-in flex ${sender === "me" ? "justify-end" : "justify-start"}`;
    const bubble = document.createElement("p");
    bubble.className = sender === "me"
      ? "max-w-[88%] rounded-2xl rounded-br-md bg-[#d98f96] px-4 py-3 text-sm leading-relaxed text-white shadow-sm sm:text-base"
      : "max-w-[88%] rounded-2xl rounded-bl-md bg-[#fff1e9] px-4 py-3 text-sm leading-relaxed text-[#655451] shadow-sm sm:text-base";
    bubble.textContent = text;
    row.append(bubble);
    chat.append(row);
    chat.scrollTop = chat.scrollHeight;
  }

  async function showTyping() {
    const row = document.createElement("div");
    row.className = "flex justify-start";
    row.innerHTML = '<div class="flex items-center gap-1 rounded-2xl rounded-bl-md bg-[#fff1e9] px-4 py-3" aria-label="typing"><span class="typing-dot h-2 w-2 rounded-full bg-[#c28a8b]"></span><span class="typing-dot h-2 w-2 rounded-full bg-[#c28a8b]"></span><span class="typing-dot h-2 w-2 rounded-full bg-[#c28a8b]"></span><span class="ml-1 text-xs text-[#9a8580]">typing...</span></div>';
    chat.append(row);
    chat.scrollTop = chat.scrollHeight;
    await wait(850);
    row.remove();
  }

  function clearComposer() {
    composer.replaceChildren();
  }

  function setOptions(question, choices, onChoose) {
    clearComposer();
    const prompt = document.createElement("p");
    prompt.className = "mb-3 text-sm font-semibold text-[#88716d]";
    prompt.textContent = question;
    const options = document.createElement("div");
    options.className = "flex flex-col gap-2 sm:flex-row";
    choices.forEach((choice) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "flex-1 rounded-2xl border border-[#edcfca] bg-white px-4 py-3 text-sm font-bold text-[#825f5c] transition hover:border-[#d98f96] hover:bg-[#fff5f1] focus:outline-none focus:ring-2 focus:ring-[#d98f96]";
      button.textContent = choice;
      button.addEventListener("click", async () => {
        if (busy) return;
        busy = true;
        clearComposer();
        addBubble(choice, "me");
        await onChoose(choice);
        busy = false;
      });
      options.append(button);
    });
    composer.append(prompt, options);
  }

  async function say(text) {
    await showTyping();
    addBubble(text);
  }

  async function start() {
    await say("Hey, boleh ngobrol sebentar?");
    await say("Aku mau minta maaf tentang sesuatu.");
    await say("Masih ingat nggak waktu aku pernah menanyakan tentang LIVE TikTok?");
    setOptions("Pilih jawabanmu:", ["Iya, ingat.", "Hmm, sedikit lupa."], async (answer) => {
      answers.push({ question: "Masih ingat nggak waktu aku pernah menanyakan tentang LIVE TikTok?", answer });
      await say("Mungkin pertanyaanku waktu itu membuat kamu merasa kurang nyaman.");
      await say("Aku minta maaf ya. Aku nggak bermaksud membuat kamu merasa terganggu.");
      await say("Kamu marah ga sama aku?");
      setOptions("Pilih jawabanmu:", ["Iya, masih.", "Enggak kok."], async (response) => {
        answers.push({ question: "Kamu marah ga sama aku?", answer: response });
        await say(response === "Iya, masih."
          ? "Maaf ya. Aku nggak bakal ulangi lagi."
          : "Syukurlaaah.");
        await say("Kalau kamu mau, tulis saja sesuatu yang bisa aku lakuin di sini...");
        showMessageInput();
      });
    });
  }

  function showMessageInput() {
    clearComposer();
    const label = document.createElement("label");
    label.htmlFor = "reply";
    label.className = "mb-2 block text-sm font-semibold text-[#88716d]";
    label.textContent = "Pesanmu";
    const textarea = document.createElement("textarea");
    textarea.id = "reply";
    textarea.required = true;
    textarea.maxLength = 2000;
    textarea.rows = 3;
    textarea.placeholder = "Tulis di sini...";
    textarea.className = "w-full resize-y rounded-2xl border border-[#edcfca] bg-white px-4 py-3 text-sm outline-none placeholder:text-[#b8a7a1] focus:border-[#d98f96] focus:ring-2 focus:ring-[#f7e1dc]";
    const submit = document.createElement("button");
    submit.type = "button";
    submit.textContent = "Kirim Pesan";
    submit.className = "mt-3 w-full rounded-2xl bg-[#d98f96] px-5 py-3 font-bold text-white shadow-sm transition hover:bg-[#c97d85] focus:outline-none focus:ring-2 focus:ring-[#d98f96] focus:ring-offset-2";
    submit.addEventListener("click", submitAnswers);
    composer.append(label, textarea, submit);
  }

  async function submitAnswers() {
    if (busy) return;
    const textarea = document.getElementById("reply");
    const message = textarea.value.trim();
    if (!message) {
      textarea.value = "";
      textarea.reportValidity();
      return;
    }

    if (!supabaseClient) {
      addBubble("Maaf, pengiriman email belum disiapkan. Pemilik kartu perlu mengatur koneksi Supabase dan MailerSend.");
      return;
    }

    busy = true;
    const submit = composer.querySelector("button");
    submit.disabled = true;
    submit.textContent = "Mengirim...";
    let sendError = null;
    try {
      const { error } = await supabaseClient.functions.invoke("send-response-email", {
        body: {
          answers,
          message: message || null
        }
      });
      sendError = error;
    } catch (error) {
      sendError = error;
    }
    if (sendError) {
      submit.disabled = false;
      submit.textContent = "Kirim Pesan";
      addBubble("Pesanmu belum terkirim. Coba lagi sebentar ya.");
      console.error("Email delivery failed:", sendError);
      busy = false;
      return;
    }

    clearComposer();
    if (message) addBubble(message, "me");
    await say("Terima kasih sudah mau membaca pesanku sampai akhir.");
    await say("Once again, I'm sorry.");
    busy = false;
  }

  start();
})();
