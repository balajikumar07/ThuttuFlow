import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { count, eq } from 'drizzle-orm';
import { Redirect } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  AmountKeypad,
  AppText,
  Badge,
  Button,
  Card,
  Chip,
  Donut,
  Input,
  Keypad,
  Money,
  Pattern,
  PinDots,
  ProgressBar,
  Segmented,
  Sheet,
  TabBar,
  Tile,
  Toggle,
  ToastProvider,
  useToast,
  type PinKey,
  type TabKey,
} from '@/components';
import { copy } from '@/copy';
import { checkEncryption, type EncryptionCheck } from '@/db/client';
import { useDb } from '@/db/DbProvider';
import { accounts, categories } from '@/db/schema';
import { SAMPLE } from '@/dev/galleryFixtures';
import { applyAmountKey, formatAmountDraft, parseAmountInput } from '@/domain/money';
import {
  CARD_ART_INK,
  CARD_ART_SHADOW,
  EMV,
  RADIUS,
  SCHEMES,
  SCREEN_PAD,
  slotColor,
  THEMES,
  ThemeProvider,
  TYPE,
  useTheme,
  type Scheme,
  type ThemeName,
  type TypeVariant,
} from '@/theme';

const G = copy.gallery;

/**
 * Dev-only component gallery (Phase 0 acceptance): every shared component, in any
 * theme × mode, with the mask on or off, plus a live database encryption check.
 * Release builds redirect away from this route.
 */
export default function GalleryRoute() {
  const [theme, setTheme] = useState<ThemeName>('ocean');
  const [scheme, setScheme] = useState<Scheme>('day');
  const [masked, setMasked] = useState(false);
  if (!__DEV__) return <Redirect href="/" />;
  return (
    <ThemeProvider override={{ name: theme, scheme, masked }}>
      <BottomSheetModalProvider>
        <ToastProvider>
          <Gallery
            theme={theme}
            scheme={scheme}
            masked={masked}
            setTheme={setTheme}
            setScheme={setScheme}
            setMasked={setMasked}
          />
        </ToastProvider>
      </BottomSheetModalProvider>
    </ThemeProvider>
  );
}

interface GalleryProps {
  theme: ThemeName;
  scheme: Scheme;
  masked: boolean;
  setTheme: (v: ThemeName) => void;
  setScheme: (v: Scheme) => void;
  setMasked: (v: boolean) => void;
}

function Gallery(p: GalleryProps) {
  const t = useTheme();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.c.canvas }} edges={['top']}>
      <ScrollView contentContainerStyle={styles.page}>
        <View style={{ gap: 4 }}>
          <AppText variant="title">{G.title}</AppText>
          <AppText variant="caption" color="muted">
            {G.subtitle}
          </AppText>
        </View>
        <Card style={styles.card}>
          <Row label={G.theme}>
            <Segmented
              items={[
                { value: 'ocean', label: G.ocean },
                { value: 'heritage', label: G.heritage },
              ]}
              value={p.theme}
              onChange={p.setTheme}
            />
          </Row>
          <Row label={G.mode}>
            <Segmented
              items={[
                { value: 'day', label: G.day },
                { value: 'dark', label: G.dark },
              ]}
              value={p.scheme}
              onChange={p.setScheme}
            />
          </Row>
          <View style={styles.between}>
            <AppText variant="bodyStrong">{G.mask}</AppText>
            <Toggle value={p.masked} onChange={p.setMasked} accessibilityLabel={G.mask} />
          </View>
        </Card>

        <AllLooks masked={p.masked} />
        <Section title={G.sections.type}>
          <TypeScale />
        </Section>
        <Section title={G.sections.money}>
          <MoneySamples />
        </Section>
        <Section title={G.sections.buttons}>
          <ButtonSamples />
        </Section>
        <Section title={G.sections.chips}>
          <ChipSamples />
        </Section>
        <Section title={G.sections.segmented}>
          <SegSample />
        </Section>
        <Section title={G.sections.toggles}>
          <ToggleSample />
        </Section>
        <Section title={G.sections.tiles}>
          <TileSamples />
        </Section>
        <Section title={G.sections.badges}>
          <View style={styles.wrap}>
            {SAMPLE.badges.map(([label, tone]) => (
              <Badge key={label} label={label} tone={tone} />
            ))}
          </View>
        </Section>
        <Section title={G.sections.inputs}>
          <InputSamples />
        </Section>
        <Section title={G.sections.pin}>
          <PinSample />
        </Section>
        <Section title={G.sections.amount}>
          <AmountSample />
        </Section>
        <Section title={G.sections.progress}>
          <ProgressBar value={0.45} />
          <ProgressBar value={0.85} tone="warn" />
          <ProgressBar value={1.1} tone="exp" />
        </Section>
        <Section title={G.sections.donut}>
          <Donut segments={SAMPLE.donut} total={SAMPLE.donutTotal} caption={SAMPLE.donutCaption} />
          <Donut segments={[]} total={0} caption={SAMPLE.donutCaption} />
        </Section>
        <Section title={G.sections.patterns}>
          <PatternSamples />
        </Section>
        <Section title={G.sections.overlays}>
          <OverlaySamples />
        </Section>
        <Section title={G.sections.tabbar}>
          <TabSample />
        </Section>
        <Section title={G.dbCheck}>
          <DbCheck />
        </Section>
      </ScrollView>
    </SafeAreaView>
  );
}

/* ----------------------------- helpers ------------------------------ */

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: 12 }}>
      <AppText variant="section">{title}</AppText>
      <Card style={styles.card}>{children}</Card>
    </View>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <AppText variant="caption" color="sub">
        {label}
      </AppText>
      {children}
    </View>
  );
}

/* ----------------------------- sections ----------------------------- */

/** One compact sample per theme × mode, side by side. */
function AllLooks({ masked }: { masked: boolean }) {
  return (
    <View style={{ gap: 12 }}>
      <AppText variant="section">{G.allLooks}</AppText>
      <View style={styles.grid}>
        {THEMES.map((name) =>
          SCHEMES.map((scheme) => (
            <ThemeProvider key={`${name}-${scheme}`} override={{ name, scheme, masked }}>
              <LookCard />
            </ThemeProvider>
          )),
        )}
      </View>
    </View>
  );
}

function LookCard() {
  const t = useTheme();
  return (
    <View style={[styles.look, { backgroundColor: t.c.canvas, borderColor: t.c.border }]}>
      <AppText variant="micro" color="sub">
        {`${t.name === 'ocean' ? G.ocean : G.heritage} · ${t.scheme === 'day' ? G.day : G.dark}`}
      </AppText>
      <Card style={{ padding: 10, gap: 6 }}>
        <Money paise={SAMPLE.money.income} kind="inc" variant="caption" weight="semibold" />
        <Money paise={SAMPLE.money.cash} kind="exp" variant="caption" weight="semibold" />
        <Money paise={SAMPLE.money.transfer} kind="xfer" variant="caption" weight="semibold" />
        <ProgressBar value={0.85} tone="warn" />
      </Card>
      <Chip label={SAMPLE.chips.date} on />
      <Button label={SAMPLE.buttons.primary} style={{ height: 40 }} />
    </View>
  );
}

function TypeScale() {
  const variants: TypeVariant[] = [
    'hero',
    'title',
    'section',
    'bodyStrong',
    'body',
    'caption',
    'micro',
  ];
  return (
    <>
      {variants.map((v) => (
        <AppText key={v} variant={v}>
          {`${v} ${TYPE[v].fontSize}`}
        </AppText>
      ))}
    </>
  );
}

function MoneySamples() {
  return (
    <>
      <Money paise={SAMPLE.money.net} variant="hero" />
      <View style={styles.between}>
        <Money paise={SAMPLE.money.income} kind="inc" />
        <Money paise={SAMPLE.money.cash} kind="exp" />
      </View>
      <View style={styles.between}>
        <Money paise={SAMPLE.money.transfer} kind="xfer" />
        <Money paise={-SAMPLE.money.spent} />
      </View>
    </>
  );
}

/** Each sample button shows a toast, so a tap visibly does something. */
function ButtonSamples() {
  const toast = useToast();
  const tapped = (label: string) => () => toast.show(`${G.tapped}: ${label}`);
  const B = SAMPLE.buttons;
  return (
    <>
      <Button label={B.primary} onPress={tapped(B.primary)} />
      <Button
        label={B.secondary}
        variant="secondary"
        icon="pencil"
        onPress={tapped(B.secondary)}
      />
      <Button label={B.ghost} variant="ghost" icon="keypad" onPress={tapped(B.ghost)} />
      <Button label={B.dashed} variant="dashed" icon="plus" onPress={tapped(B.dashed)} />
      <Button label={B.disabled} disabled onPress={tapped(B.disabled)} />
      <Button label={B.primary} loading />
    </>
  );
}

function ChipSamples() {
  const [on, setOn] = useState<'all' | 'this'>('all');
  return (
    <View style={styles.wrap}>
      <Chip label={SAMPLE.chips.date} on />
      <Chip label={SAMPLE.chips.type} caret />
      <Chip label={SAMPLE.chips.account} caret icon="bank" />
      <Chip label={SAMPLE.chips.all} count={4} on={on === 'all'} onPress={() => setOn('all')} />
      <Chip
        label={SAMPLE.chips.thisMonth}
        count={2}
        on={on === 'this'}
        onPress={() => setOn('this')}
      />
    </View>
  );
}

function SegSample() {
  const [v, setV] = useState<'bank' | 'card'>('bank');
  return <Segmented items={SAMPLE.seg} value={v} onChange={setV} />;
}

function ToggleSample() {
  const [a, setA] = useState(true);
  const [b, setB] = useState(false);
  return (
    <View style={styles.wrap}>
      <Toggle value={a} onChange={setA} accessibilityLabel={SAMPLE.toggleLabel} />
      <Toggle value={b} onChange={setB} accessibilityLabel={SAMPLE.toggleLabel} />
      <Toggle value disabled accessibilityLabel={SAMPLE.toggleLabel} />
    </View>
  );
}

function TileSamples() {
  const t = useTheme();
  return (
    <>
      <View style={styles.wrap}>
        {SAMPLE.tiles.map((icon, i) => (
          <Tile key={icon} icon={icon} bg={{ raw: slotColor(t.chart, i) }} fg="onBrand" />
        ))}
      </View>
      <View style={styles.wrap}>
        <Tile icon="msg" size={40} radius={12} />
        <Tile icon="phone" size={40} radius={12} bg="subtle" fg="sub" />
        <Tile icon="swap" bg="xferSoft" fg="xfer" />
        <Tile icon="gift" bg="incSoft" fg="inc" />
        <Tile icon="food" bg="expSoft" fg="exp" />
      </View>
    </>
  );
}

function InputSamples() {
  const [name, setName] = useState<string>(SAMPLE.inputs.nicknameValue);
  const [last4, setLast4] = useState('901');
  return (
    <>
      <Input label={SAMPLE.inputs.nickname} icon="bank" value={name} onChangeText={setName} />
      <Input
        label={SAMPLE.inputs.last4}
        prefix="•••• "
        value={last4}
        onChangeText={(v) => setLast4(v.replace(/\D/g, '').slice(0, 4))}
        keyboardType="number-pad"
        maxLength={4}
        counter={`${last4.length}/4`}
        help={copy.input.lastFourHelp}
      />
      <Input label={SAMPLE.inputs.limit} prefix="₹" value="" error={SAMPLE.inputs.limitError} />
    </>
  );
}

function PinSample() {
  const [pin, setPin] = useState('');
  const [err, setErr] = useState(false);
  const [shake, setShake] = useState(0);
  const onKey = (k: PinKey) => {
    if (k === 'bio') return;
    if (k === 'del') {
      setPin((x) => x.slice(0, -1));
      return;
    }
    const next = (pin + k).slice(0, 4);
    setErr(false);
    setPin(next);
    if (next.length === 4) {
      if (next === SAMPLE.demoPin) {
        setTimeout(() => setPin(''), 400);
      } else {
        setErr(true);
        setShake((s) => s + 1);
        setTimeout(() => {
          setPin('');
          setErr(false);
        }, 700);
      }
    }
  };
  return (
    <>
      <PinDots filled={pin.length} error={err} shakeKey={shake} />
      <Keypad onKey={onKey} biometric />
    </>
  );
}

function AmountSample() {
  const [draft, setDraft] = useState('');
  const parsed = parseAmountInput(draft);
  return (
    <>
      <View style={{ alignItems: 'center', gap: 4 }}>
        <AppText variant="hero">{`₹${formatAmountDraft(draft)}`}</AppText>
        <AppText variant="caption" color={parsed.ok ? 'sub' : 'exp'}>
          {parsed.ok ? `${parsed.paise} paise` : copy.amount.errors[parsed.error]}
        </AppText>
      </View>
      <AmountKeypad onKey={(k) => setDraft((d) => applyAmountKey(d, k))} />
    </>
  );
}

function PatternSamples() {
  const t = useTheme();
  return (
    <>
      <View style={[styles.patternBox, { height: 150 }]}>
        <Pattern kind="hero" />
      </View>
      <View style={[styles.cardArt, { boxShadow: CARD_ART_SHADOW }]}>
        <Pattern kind="card" />
        <View style={styles.between}>
          <AppText weight="semibold" style={{ color: CARD_ART_INK[t.name] }}>
            {SAMPLE.cardArt.name}
          </AppText>
        </View>
        <View style={[styles.emv, { backgroundColor: EMV.mid, borderColor: EMV.edge }]} />
        <AppText variant="bodyStrong" style={{ color: CARD_ART_INK[t.name], letterSpacing: 2 }}>
          {SAMPLE.cardArt.last4}
        </AppText>
      </View>
      <View style={[styles.patternBox, { height: 200 }]}>
        <Pattern kind="lock" />
      </View>
    </>
  );
}

function OverlaySamples() {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button label={G.showToast} variant="secondary" onPress={() => toast.show(G.toast)} />
      <Button label={G.openSheet} variant="secondary" onPress={() => setOpen(true)} />
      <Sheet open={open} onClose={() => setOpen(false)} title={G.sheetTitle}>
        <AppText color="sub">{G.sheetBody}</AppText>
        <AmountSample />
        <Button label={G.close} onPress={() => setOpen(false)} />
      </Sheet>
    </>
  );
}

function TabSample() {
  const [tab, setTab] = useState<TabKey>('home');
  return (
    <View style={{ marginHorizontal: -16, marginBottom: -16, paddingTop: 30, overflow: 'hidden' }}>
      <TabBar active={tab} onTab={setTab} inline />
    </View>
  );
}

function DbCheck() {
  const { sqlite, db, mode } = useDb();
  const [res, setRes] = useState<(EncryptionCheck & { cats: number; cash: number }) | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const run = async () => {
    try {
      // Expo Go has no encryption to prove, so skip reading the file header there.
      const enc: EncryptionCheck =
        mode === 'dev-plain'
          ? {
              cipherVersion: null,
              headerEncrypted: false,
              path: sqlite.databasePath,
              sizeBytes: null,
            }
          : await checkEncryption(sqlite);
      const cats = db.select({ n: count() }).from(categories).get()?.n ?? 0;
      const cash =
        db.select({ n: count() }).from(accounts).where(eq(accounts.type, 'cash')).get()?.n ?? 0;
      setRes({ ...enc, cats, cash });
      setErr(null);
    } catch (e) {
      setErr(String(e));
    }
  };
  return (
    <>
      <Button label={G.dbRun} variant="secondary" icon="shield" onPress={run} />
      {res ? (
        <View style={{ gap: 6 }}>
          {mode === 'dev-plain' ? (
            <Badge label={G.dbDevPlain} tone="warn" />
          ) : (
            <Badge
              label={res.headerEncrypted ? G.dbEncrypted : G.dbPlain}
              tone={res.headerEncrypted ? 'inc' : 'exp'}
            />
          )}
          <AppText
            variant="caption"
            color="sub"
          >{`${G.dbCipher}: ${res.cipherVersion ?? '—'}`}</AppText>
          <AppText
            variant="caption"
            color="sub"
          >{`${G.dbRows}: ${res.cats} categories · ${res.cash} cash account`}</AppText>
          <AppText
            variant="caption"
            color="muted"
          >{`${G.dbFile}: ${res.path} (${res.sizeBytes ?? 0} B)`}</AppText>
        </View>
      ) : null}
      {err ? (
        <AppText variant="caption" color="exp">
          {err}
        </AppText>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  page: { padding: SCREEN_PAD, gap: 24, paddingBottom: 48 },
  card: { padding: 16, gap: 12 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  look: {
    width: '47%',
    flexGrow: 1,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    padding: 10,
    gap: 8,
  },
  patternBox: { borderRadius: RADIUS.card, overflow: 'hidden' },
  cardArt: {
    height: 164,
    borderRadius: RADIUS.cardArt,
    overflow: 'hidden',
    paddingVertical: 16,
    paddingHorizontal: 18,
  },
  emv: { width: 38, height: 28, borderRadius: 6, marginTop: 14, borderWidth: 1 },
});
