import { CenteredPageShell } from "@/components/CenteredPageShell";
import { getServerLang } from "@/lib/i18n-server";
import { HomeSearch } from "./HomeSearch";

export default async function HomePage() {
  const lang = await getServerLang();

  return (
    <CenteredPageShell lang={lang}>
      <HomeSearch lang={lang} />
    </CenteredPageShell>
  );
}
