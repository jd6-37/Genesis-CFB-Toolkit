// Offseason rules (user, 2026-11-12): every number the computer's offseason uses, behind a spoiler warning,
// with each section's reset, a reset for everything, and rules files to move them between dynasties.
import { hasJc } from '../../core/dynasty/edition';
import { tierOf, usesTiers } from '../../core/dynasty/recruitTier';
import { hasRedshirts } from '../../core/dynasty/redshirts';
import { Button, Check, Confirm, Modal, Note, PageHead, SubHead } from '../../ui';
import { useRef, useState } from 'react';
import {
  RULE_SECTIONS, defaultRules, changedRules, readRulesFile, ruleProblems, rulesFileText, rulesOf, setRules,
  type OffseasonRules, type RuleField,
} from '../../core/dynasty/rules';
import { href, useDyn } from './ui';
import { hasTransfers } from '../../core/dynasty/edition';
import { securityOf } from '../../core/dynasty/carousel';
import type { OffseasonActions } from './OffseasonPage';
import { simOf, setSim, statsOf, setStats } from '../../core/dynasty/seasonSim';
import { SIM_DEFAULTS } from '../../core/simSettings';
import { SimSettingsBox } from '../season/SimSettingsBox';
import { StatSettingsBox } from '../season/StatSettingsBox';
import { STATS_DEFAULTS } from '../../core/simStats';
import '../season/season.css';

const SEEN_KEY = 'dy-rules-spoilers-ok';

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** A number as the field shows it: percentages as 0-100. */
const toShown = (f: RuleField, v: number) => (f.kind === 'pct' ? Math.round(v * 1000) / 10 : v);
const fromShown = (f: RuleField, v: number) => (f.kind === 'pct' ? v / 100 : f.kind === 'int' ? Math.round(v) : v);
const showDefault = (f: RuleField, v: number | number[]) =>
  (Array.isArray(v) ? v : [v]).map((x) => (f.kind === 'pct' ? `${toShown(f, x)}%` : `${x}`)).join(', ');

const securityText = (n: number) => (n === 5 ? '5, real life' : n === 10 ? '10, nobody is fired' : n === 0 ? '0, hot seats everywhere' : String(n));

/** A per-star rule's label in a 1994 dynasty: "4★" → "All-State"; the two unrated levels keep a number to tell them apart. */
const tierItem = (label?: string): string | undefined => {
  const m = label?.match(/^(\d)★$/);
  return m ? tierOf(Number(m[1]))?.name ?? `Unrated (${m[1]})` : label;
};

export function Rules({ actions, busy }: { actions: OffseasonActions; busy: string | null }) {
  const { d } = useDyn();
  const tiers = usesTiers(d);
  const DEFAULT_RULES = defaultRules(d);
  // The 1994 edition has no transfer portal: its numbers aren't shown (they stay in the rules file).
  const portal = hasTransfers(d);
  const [ok, setOk] = useState(() => { try { return sessionStorage.getItem(SEEN_KEY) === '1'; } catch { return false; } });
  const [draft, setDraft] = useState<OffseasonRules>(() => rulesOf(d));
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [reset, setReset] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const saved = rulesOf(d);
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const changedCount = Object.keys(changedRules(saved, d)).length;

  if (!ok) {
    return (
      <section className="dy-rules">
        <Modal
          title="Spoiler warning"
          actions={<>
            <Button onClick={() => { try { sessionStorage.setItem(SEEN_KEY, '1'); } catch { /* private mode */ } setOk(true); }}>Show me the rules</Button>
            <Button variant="quiet" href={href('manage')}>Go back</Button>
          </>}
        >
            <p>
              This page shows exactly how the computer runs the offseason: who goes pro, who transfers, how recruits decide, how players develop.
              Knowing the numbers can take some of the challenge out of your dynasty.
            </p>
            <p>You can change any of them for this dynasty.</p>
        </Modal>
      </section>
    );
  }

  const set = (key: keyof OffseasonRules, v: number | number[]) => { setMsg(null); setDraft((x) => ({ ...x, [key]: v })); };
  const save = (rules: Partial<OffseasonRules>, text: string) => {
    const bad = ruleProblems(changedRules(rules, d));
    if (bad.length) return setMsg({ kind: 'error', text: bad.join(' ') });
    void actions.run('Saving the rules…', async () => {
      await actions.commit(setRules(d, rules));
      setMsg({ kind: 'ok', text });
    });
  };

  return (
    <section className="dy-rules">
      <PageHead title="Offseason rules" />
      <p>
        Every number the offseason uses, for this dynasty. Changes apply from the next offseason step; nothing already decided is redone.
        {changedCount ? ` ${changedCount} ${changedCount === 1 ? 'rule differs' : 'rules differ'} from the defaults.` : ' All rules are the defaults.'}
      </p>
      <div className="dy-row">
        <Button disabled={!dirty || !!busy} onClick={() => save(draft, 'The rules are saved.')}>Save changes</Button>
        <Button variant="quiet" disabled={!dirty} onClick={() => { setDraft(saved); setMsg(null); }}>Undo changes</Button>
        <Button variant="quiet" disabled={!!busy} onClick={() => setReset(true)}>Reset everything</Button>
      </div>
      {reset && (
        <Confirm
          title="Reset every rule?"
          lose={[changedCount ? `Your ${changedCount} changed ${changedCount === 1 ? 'rule' : 'rules'}: every rule goes back to its default and is saved` : 'Every rule goes back to its default and is saved', ...(dirty ? ['Your unsaved changes'] : [])]}
          note="Export the rules first if you may want them back."
          go="Reset every rule" stay="Keep my rules"
          onStay={() => setReset(false)}
          onGo={() => { setReset(false); setDraft(DEFAULT_RULES); save(DEFAULT_RULES, 'Every rule is back to its default.'); }}
        />
      )}
      <div className="dy-row">
        <Button variant="quiet" onClick={() => download(`${d.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'dynasty'}-offseason-rules.json`, rulesFileText(d))}>Export rules</Button>
        <Button variant="quiet" disabled={!!busy} onClick={() => fileRef.current?.click()}>Import rules</Button>
        <input ref={fileRef} type="file" accept=".json" hidden onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          try {
            const rules = readRulesFile(await f.text());
            const all = { ...DEFAULT_RULES, ...rules };
            setDraft(all);
            save(all, `Imported ${Object.keys(rules).length} changed ${Object.keys(rules).length === 1 ? 'rule' : 'rules'} from ${f.name}.`);
          } catch (err) {
            setMsg({ kind: 'error', text: (err as Error).message });
          }
        }} />
      </div>
      {msg && <Note kind={msg.kind}>{msg.text}</Note>}

      <SimSettingsBox
        value={simOf(d)} loaded={SIM_DEFAULTS} disabled={!!busy} homeNote="2026 test34 / 1994 test37 or later"
        intro="How the game decides the games you don't play (CPU vs CPU). Saved at once; it goes into every season ROM you download from now on (2026 test33 / 1994 test36 or later). Each setting changes scoring and upsets together."
        onChange={(s) => void actions.run('Saving the season sim…', async () => {
          await actions.commit(setSim(d, s));
          setMsg({ kind: 'ok', text: 'The season sim settings are saved. Download the season ROM again to use them.' });
        })}
      />
      <StatSettingsBox
        value={statsOf(d)} loaded={STATS_DEFAULTS} disabled={!!busy}
        intro="Scales the players' stats in the games you don't play (CPU vs CPU); 100% is the game's own numbers. Saved at once; it goes into every season ROM you download from now on (2026 test39 / 1994 test42 or later). Longer Game Length settings already give simulated games more plays, so if you play long games you may want to raise them all. Touchdowns are never scaled."
        onChange={(s) => void actions.run('Saving the sim stats…', async () => {
          await actions.commit(setStats(d, s));
          setMsg({ kind: 'ok', text: 'The sim stats are saved. Download the season ROM again to use them.' });
        })}
      />

      {d.coaches && (
        <div className="dy-rules-coaches">
          <SubHead>Coaches</SubHead>
          <Check checked={d.yourCoachFired !== false} onChange={(on) => void actions.run('Saving…', async () => { await actions.commit({ ...d, yourCoachFired: on ? undefined : false }); })}>
            Your teams' coaches can be fired
          </Check>
          <p className="dy-small dy-dim">Off: in the coaching carousel only the other schools fire their coaches. Your teams' coaches are never fired in their first two seasons. The other schools very rarely fire a coach after one season and a little more often after two; from the third, a hot seat can cost him the job.</p>
          <label className="dy-security">
            <span>Coach job security</span>
            <span className="dy-small dy-dim dy-security-note">For every coach: the computer's teams and yours.</span>
            <input type="range" min={0} max={10} step={1} value={securityOf(d)} disabled={!!busy}
              aria-valuetext={securityText(securityOf(d))}
              onChange={(e) => void actions.run('Saving…', async () => { const n = Number(e.target.value); await actions.commit({ ...d, coachSecurity: n === 5 ? undefined : n }); })} />
            <b>{securityText(securityOf(d))}</b>
            <span className="dy-small dy-dim dy-security-ends"><span>Hot seats</span><span>Nobody fired</span></span>
          </label>
          <p className="dy-small dy-dim">How easily coaches lose their jobs. At 5 (the default) about 13 coaches are fired after a season in a 2026 dynasty (about 9 in a 1994 one), close to real life; at 0 about three times as many, at 8 about a third, at 10 nobody. It works within the rules above.</p>
          <Check checked={!!d.coachSim} onChange={(on) => void actions.run('Saving…', async () => { await actions.commit({ ...d, coachSim: on ? true : undefined }); })}>
            Coaches affect the sim
          </Check>
          <p className="dy-small dy-dim">On: in each season ROM downloaded after this, a team whose head coach is clearly better than the typical head coach gets +1 OFF (from his Passing and Running) and +1 DEF (from his Defense); a clearly weaker one gets −1. With +1 on both sides a team wins about 56% of its games against an equal team instead of 50%. The app's own OVRs and poll don't change.</p>
        </div>
      )}

      {RULE_SECTIONS.filter((sec) => portal || !sec.portal).map((sec) => {
        const secChanged = sec.fields.some((f) => JSON.stringify(draft[f.key]) !== JSON.stringify(DEFAULT_RULES[f.key]));
        return (
          <section key={sec.title} className="dy-rule-sec">
            <SubHead>{sec.title}</SubHead>
            <p className="dy-small dy-dim">{sec.intro}</p>
            {sec.warn && <Note>{sec.warn}</Note>}
            {sec.fields.filter((f) => (portal || !f.portal) && (!f.redshirts || hasRedshirts(d)) && (!f.fiveYears || !hasRedshirts(d)) && (!f.jc || hasJc(d))).map((f) => {
              const v = draft[f.key] as number | number[];
              const def = DEFAULT_RULES[f.key] as number | number[];
              const changed = JSON.stringify(v) !== JSON.stringify(def);
              const input = (x: number, i?: number, label?: string) => (
                <label key={i ?? 0} className="dy-rule-in">
                  {label && <span className="dy-small dy-dim">{label}</span>}
                  <input
                    type="number" inputMode="decimal" step={f.kind === 'int' ? 1 : 'any'}
                    min={toShown(f, f.min)} max={toShown(f, f.max)} value={toShown(f, x)}
                    aria-label={label ? `${f.label}, ${label}` : f.label}
                    onChange={(e) => {
                      const n = fromShown(f, Number(e.target.value));
                      if (!Number.isFinite(n)) return;
                      if (Array.isArray(v)) { const arr = v.slice(); arr[i!] = n; set(f.key, arr); } else set(f.key, n);
                    }}
                  />
                  {f.kind === 'pct' && <span className="dy-small">%</span>}
                </label>
              );
              return (
                <div key={f.key} className={`dy-rule${changed ? ' dy-rule-changed' : ''}`}>
                  <div className="dy-rule-label">
                    <span>{f.label}</span>
                    {changed && <span className="dy-rule-flag">changed</span>}
                    <span className="dy-small dy-dim">{f.help ? `${tiers ? f.help.replace('By stars.', 'By rating (the two unrated levels apart).').replace('of the same stars', 'of the same rating') : f.help} ` : ''}Default {showDefault(f, def)}.</span>
                  </div>
                  <div className="dy-rule-inputs">{Array.isArray(v) ? v.map((x, i) => input(x, i, tiers ? tierItem(f.items?.[i]) : f.items?.[i])) : input(v)}</div>
                </div>
              );
            })}
            {secChanged && (
              <span className="dy-small"><Button variant="link" onClick={() => { setMsg(null); setDraft((x) => ({ ...x, ...Object.fromEntries(sec.fields.map((f) => [f.key, DEFAULT_RULES[f.key]])) })); }}>
                Reset {sec.title.toLowerCase()} to the defaults
              </Button></span>
            )}
          </section>
        );
      })}
      <div className="dy-row dy-next">
        <Button disabled={!dirty || !!busy} onClick={() => save(draft, 'The rules are saved.')}>Save changes</Button>
      </div>
    </section>
  );
}
