(() => {
  const votesUrl = String((window.LEADERBOARD_CONFIG || {}).votesUrl || "");
  const OPENS_AT = Date.parse("2027-01-01T14:00:00+01:00");
  const CLOSES_AT = Date.parse("2027-02-01T00:00:00+01:00");
  const VISIBLE_ENTRIES = 5;
  const REFRESH_DELAY = 5 * 60_000;
  const RETRY_DELAY = 30_000;

  const teaser = document.getElementById("among-teaser");
  const resultsSection = document.getElementById("among-results");
  const countdown = document.getElementById("countdown");
  const summary = document.getElementById("vote-summary");
  const status = document.getElementById("vote-status");
  const grid = document.getElementById("vote-grid");
  const expanded = new Set();

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function plural(count, word) {
    return `${count} ${word}${count > 1 ? "s" : ""}`;
  }

  function updateCountdown() {
    const remaining = OPENS_AT - Date.now();
    if (remaining <= 0) {
      teaser.hidden = true;
      resultsSection.hidden = false;
      document.title = "Classement Among Us | Team Royale";
      loadResults();
      return;
    }
    const seconds = Math.ceil(remaining / 1000);
    const parts = [
      [Math.floor(seconds / 86400), "j"],
      [Math.floor((seconds % 86400) / 3600), "h"],
      [Math.floor((seconds % 3600) / 60), "min"],
      [seconds % 60, "s"]
    ];
    countdown.textContent = parts.map(([value, unit]) => `${String(value).padStart(2, "0")} ${unit}`).join(" · ");
    setTimeout(updateCountdown, 1000);
  }

  function buildEntry(entry, rank, maximum) {
    const item = element("li", `vote-entry${rank === 1 ? " is-first" : ""}`);
    const info = element("div", "vote-info");
    const meter = element("div", "vote-meter");
    meter.setAttribute("aria-hidden", "true");
    const fill = element("span");
    fill.style.width = `${Math.max(4, (entry.votes / maximum) * 100)}%`;
    meter.append(fill);
    info.append(element("span", "vote-name", entry.names.join(" + ")), meter);
    item.append(element("span", "vote-rank", String(rank)), info, element("span", "vote-count", plural(entry.votes, "vote")));
    return item;
  }

  function buildCard(question) {
    const card = element("article", "vote-card");
    const heading = element("h2", "vote-title");
    const emoji = element("span", "vote-emoji", question.emoji);
    emoji.setAttribute("aria-hidden", "true");
    heading.append(emoji, element("span", "", question.title));
    card.append(heading, element("p", "vote-question", question.text));

    if (!question.ranking.length) {
      card.append(element("p", "vote-empty", "Aucun vote pour le moment."));
      return card;
    }

    const list = element("ol", "vote-list");
    const maximum = question.ranking[0].votes;
    let rank = 1;
    question.ranking.forEach((entry, index) => {
      // Même nombre de votes : même place.
      if (index && entry.votes < question.ranking[index - 1].votes) rank = index + 1;
      const item = buildEntry(entry, rank, maximum);
      item.hidden = index >= VISIBLE_ENTRIES && !expanded.has(question.id);
      list.append(item);
    });
    card.append(list);

    if (question.ranking.length > VISIBLE_ENTRIES) {
      const button = element("button", "vote-more");
      button.type = "button";
      const refreshButton = () => {
        const isOpen = expanded.has(question.id);
        button.textContent = isOpen ? "Réduire" : `Voir les ${question.ranking.length} réponses`;
        button.setAttribute("aria-expanded", String(isOpen));
        [...list.children].forEach((item, index) => {
          item.hidden = index >= VISIBLE_ENTRIES && !isOpen;
        });
      };
      button.addEventListener("click", () => {
        if (!expanded.delete(question.id)) expanded.add(question.id);
        refreshButton();
      });
      refreshButton();
      card.append(button);
    }
    return card;
  }

  function render(data) {
    const updatedAt = new Intl.DateTimeFormat("fr-FR", {
      day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris"
    }).format(new Date(data.generatedAt));
    const state = Date.now() < CLOSES_AT
      ? "Vote ouvert jusqu’au 31 janvier à 23h59 avec /vote sur Discord"
      : "Vote terminé, classement définitif";
    summary.textContent = `${plural(data.voters, "votant")} · ${state} · Mis à jour le ${updatedAt}`;
    status.hidden = true;
    grid.replaceChildren(...data.questions.map(buildCard));
  }

  async function loadResults() {
    let delay = REFRESH_DELAY;
    try {
      const url = new URL(votesUrl);
      url.searchParams.set("t", String(Date.now()));
      const response = await fetch(url, { cache: "no-store" });
      if (response.status === 404) {
        delay = RETRY_DELAY;
        status.textContent = "Les premiers résultats arrivent dans quelques minutes…";
      } else {
        if (!response.ok) throw new Error(`code ${response.status}`);
        render(await response.json());
      }
    } catch (error) {
      delay = RETRY_DELAY;
      // Un classement déjà affiché reste visible si une actualisation échoue.
      if (!grid.children.length) {
        status.textContent = `Impossible de charger le classement (${error.message}). Nouvel essai dans un instant.`;
      }
    }
    setTimeout(loadResults, delay);
  }

  updateCountdown();
})();
