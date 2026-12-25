import { LoadingPage } from "@/components/LoadingPage";
import { getMessages } from "@/lib/i18n";
import { getServerLang } from "@/lib/i18n-server";

export default async function PostsLoading() {
  const lang = await getServerLang();
  return <LoadingPage lang={lang} text={getMessages(lang).postsLoading} />;
}
