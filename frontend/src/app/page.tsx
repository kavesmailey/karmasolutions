import Image from "next/image";

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-between bg-[#16213E] px-6 py-10 text-center">
      <header className="flex flex-col items-center gap-3">
        <Image
          src="/karmafulllogo.svg"
          alt="راهکارهای کارما"
          width={144}
          height={72}
          priority
          className="h-auto w-28 sm:w-36"
        />
        <p className="text-sm text-white/80 sm:text-base">
          تکمیل‌ هوشمند زنجیره‌ تامین
        </p>
      </header>
      <p className="text-xl text-white sm:text-2xl">
        در حال به‌روزرسانی هستیم؛ به‌زودی برمی‌گردیم
      </p>
      <a
        href="https://instagram.com/karmasolutions.ir"
        target="_blank"
        rel="noopener noreferrer"
        dir="ltr"
        className="rounded-full bg-[#FFCE54] px-6 py-2 text-sm font-medium text-[#16213E] transition-opacity hover:opacity-90"
      >
        instagram @karmasolutions.ir
      </a>
    </main>
  );
}
