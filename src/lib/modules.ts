import type { LucideIcon } from "lucide-react";
import {
  BoxesIcon,
  CalendarClockIcon,
  ClipboardListIcon,
  DoorOpenIcon,
  FileTextIcon,
  HandHelpingIcon,
  ListChecksIcon,
  PackageIcon,
  PlugIcon,
  SirenIcon,
  TimerIcon,
  UsersIcon,
} from "lucide-react";

export interface PanelModule {
  slug: string;
  name: string;
  description: string;
  icon: LucideIcon;
  phase: 1 | 2;
  /** false: shown on the home page, not open yet. */
  ready: boolean;
}

/** The panel's modules, in the order of the plan (faza 1, then faza 2). */
export const modules: PanelModule[] = [
  { slug: "aktivnosti", name: "Aktivnosti", description: "Rokovi, zaduženi i status svake aktivnosti logistike.", icon: ListChecksIcon, phase: 1, ready: true },
  { slug: "clanovi", name: "Članovi", description: "Tim logistike i pomoćna logistika, sa kontaktima.", icon: UsersIcon, phase: 1, ready: true },
  { slug: "sale", name: "Sale i ključevi", description: "Sale, namena, period korišćenja i ko drži ključ.", icon: DoorOpenIcon, phase: 1, ready: true },
  { slug: "agenda", name: "Agenda", description: "Satnica po danima, sa proverom preklapanja sala.", icon: CalendarClockIcon, phase: 1, ready: true },
  { slug: "zalihe", name: "Zalihe", description: "Stanje, šta fali i raspodela po lokacijama.", icon: BoxesIcon, phase: 1, ready: true },
  { slug: "masterplan", name: "Masterplan", description: "Detaljan redosled aktivnosti tokom projekta.", icon: ClipboardListIcon, phase: 2, ready: true },
  { slug: "smene", name: "Smene", description: "Šefovi smena, članovi i pokrivenost masterplana.", icon: TimerIcon, phase: 2, ready: true },
  { slug: "prijava", name: "Pomoćna logistika", description: "Prijava FONIS-ovaca za smene na danima projekta.", icon: HandHelpingIcon, phase: 2, ready: true },
  { slug: "oprema", name: "Oprema", description: "Produžni kablovi i kuvala: ko donosi, gde su, vraćeni.", icon: PlugIcon, phase: 2, ready: true },
  { slug: "paketi", name: "Paketi", description: "Prijem paketa od partnera, sa CR-om.", icon: PackageIcon, phase: 2, ready: true },
  { slug: "forme", name: "Forme", description: "Google forme projekta i odgovori uživo, kao u HR panelu.", icon: FileTextIcon, phase: 2, ready: true },
  { slug: "dan", name: "Dan-D", description: "Na dan projekta: šta je sada, ko je dežuran i šta fali.", icon: SirenIcon, phase: 2, ready: true },
];
