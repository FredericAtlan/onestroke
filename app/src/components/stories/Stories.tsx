import { useState } from "react";
import { GROUPS, QUESTIONS, stories, story, type Group, type Question, type StoryCard } from "../../bridge/index.ts";
import { Icon } from "../icons.tsx";
import { useRoute } from "../router.ts";
import { Disclaimer } from "../ui.tsx";

/** Other words a visitor may type for each of the three questions. */
const WORDS: Record<Question, string> = {
  well: "all goes well",
  default: "someone defaults defaulting",
  cheat: "someone cheats cheating cheater fraud",
};

export function Stories() {
  const [, param] = useRoute();
  const [question, setQuestion] = useState<Question>();
  const [text, setText] = useState("");
  const [group, setGroup] = useState<Group | undefined>(GROUPS.find((g) => g.key === param)?.key);
  const [refusals, setRefusals] = useState(false);
  const [quick, setQuick] = useState(false);
  const [more, setMore] = useState(Boolean(group));

  const needle = text.trim().toLowerCase();
  const found = stories.filter(
    (s) =>
      (!question || s.question === question) &&
      (!group || s.group === group) &&
      (!refusals || s.refuses) &&
      (!quick || !s.waits) &&
      needle.split(/\s+/).every((word) => `${s.code} ${s.title} ${s.line} ${story(s.id)?.sentences.join(" ") ?? ""} ${WORDS[s.question]}`.toLowerCase().includes(word)),
  );
  const filtered = question || group || refusals || quick || needle;

  return (
    <div className="page">
      <header className="page-head">
        <h1 className="large-title">Stories</h1>
        <a className="button button-tinted button-small" href="#/replay"><Icon name="bolt" size={16} />Replay all</a>
      </header>

      <label className="search">
        <Icon name="search" size={18} />
        <input type="search" placeholder="Search a story or a code" value={text} onChange={(e) => setText(e.target.value)} aria-label="Search stories" />
      </label>
      <div className="chips" role="group" aria-label="Filter by question">
        <button type="button" aria-pressed={!question} onClick={() => setQuestion(undefined)}>All</button>
        {QUESTIONS.map((q) => (
          <button key={q.key} type="button" aria-pressed={question === q.key} onClick={() => setQuestion(question === q.key ? undefined : q.key)}>{q.label}</button>
        ))}
        <button type="button" className="chip-more" aria-expanded={more} onClick={() => setMore(!more)}>More filters</button>
      </div>
      {more && (
        <div className="chips chips-more" role="group" aria-label="More filters">
          {GROUPS.map((g) => (
            <button key={g.key} type="button" aria-pressed={group === g.key} onClick={() => setGroup(group === g.key ? undefined : g.key)}>{g.label}</button>
          ))}
          <button type="button" aria-pressed={refusals} onClick={() => setRefusals(!refusals)}>Shows a refusal</button>
          <button type="button" aria-pressed={quick} onClick={() => setQuick(!quick)}>No waiting</button>
        </div>
      )}
      <p className="count" role="status">{filtered ? `${found.length} of ${stories.length} stories` : `${stories.length} stories`}</p>

      {GROUPS.map((g) => {
        const inside = found.filter((s) => s.group === g.key);
        if (!inside.length) return null;
        return (
          <section key={g.key} className="block">
            <h2 className="section-title">{g.label}<small>{g.hint}</small></h2>
            <ul className="list list-grid">
              {inside.map((s) => <Item key={s.id} story={s} />)}
            </ul>
          </section>
        );
      })}
      {!found.length && <p className="callout">No story matches. Clear a filter to see them again.</p>}
      <Disclaimer />
    </div>
  );
}

function Item({ story }: { story: StoryCard }) {
  return (
    <li>
      <a className="row story-row" href={`#/story/${story.id}`}>
        <span className={`code code-${story.group}`}>{story.code}</span>
        <span className="row-main">
          <b>{story.title}</b>
          <small>{story.line}</small>
        </span>
        <span className={`status status-${story.recorded}`} title={story.recorded === "passed" ? "Ended as expected in our run" : "Not run yet"}>
          {story.recorded === "passed" ? <Icon name="check" size={13} /> : null}
          <span className="sr-only">{story.recorded === "passed" ? "passed in our recorded run" : "not run yet"}</span>
        </span>
        <Icon name="chevron" size={15} />
      </a>
    </li>
  );
}
