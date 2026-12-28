import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { ClientListing } from "@/components/client-listing";
import { auth } from "@/lib/auth";
import { getLocale } from "@/lib/locale-server";
import { previewShare, ShareError } from "@/lib/share-service";

export default async function PreviewPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");
  const { id } = await params;
  const options = await searchParams;
  const locale = await getLocale();
  const preview = await previewShare(session.user.id, id, {
    showPrice: options.showPrice === "1",
    showContact: options.showContact === "1",
    showLocation: options.showLocation === "1",
  }).catch(error => {
    if (error instanceof ShareError) notFound();
    throw error;
  });
  return <>
    <div className="bg-primary-subtle px-4 py-2 text-center text-sm font-medium text-primary">
      {locale === "ar" ? "معاينة خاصة · لم يتم إنشاء رابط" : "Private preview · No link created"}
    </div>
    <ClientListing {...preview} locale={locale} />
  </>;
}
