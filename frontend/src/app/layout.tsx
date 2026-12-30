import type { Metadata } from "next";
import { Vazirmatn } from "next/font/google";
import localFont from "next/font/local";
import "./globals.css";
import { DirectionProvider } from "@/components/ui/direction";

const vazirmatn = Vazirmatn({
  subsets: ["arabic"],
  variable: "--font-sans",
});

// headings
const lahzeh = localFont({
  src: [
    { path: "./fonts/Lahzeh-Light.woff2", weight: "300" },
    { path: "./fonts/Lahzeh-Bold.woff2", weight: "700" },
    { path: "./fonts/Lahzeh-ExtraBold.woff2", weight: "800" },
  ],
  variable: "--font-lahzeh",
});

export const metadata: Metadata = {
  title: "راهکارهای کارما",
  description: "پلتفرم تأمین‌کنندگان راهکارهای کارما",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="fa"
      dir="rtl"
      suppressHydrationWarning
      className={`${vazirmatn.variable} ${lahzeh.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <DirectionProvider direction="rtl">{children}</DirectionProvider>
      </body>
    </html>
  );
}
