import { Suspense } from "react";
import { BusinessProfile } from "./business-profile";

async function BusinessProfileLoader({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <BusinessProfile slug={slug} />;
}

export const metadata = { title: "Book a service" };

export default function BusinessProfilePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <div className="flex flex-1 justify-center bg-zinc-50 px-4 py-10 sm:px-6 sm:py-16 dark:bg-black">
      <main className="w-full max-w-3xl">
        <Suspense
          fallback={
            <p className="text-sm text-zinc-600 dark:text-zinc-400" role="status">
              Loading business...
            </p>
          }
        >
          <BusinessProfileLoader params={params} />
        </Suspense>
      </main>
    </div>
  );
}
