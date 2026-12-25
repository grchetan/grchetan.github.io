import { Toaster as Sonner } from "sonner";

type ToasterProps = React.ComponentProps<typeof Sonner>;

const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      className="toaster group"
      closeButton
      offset={18}
      gap={8}
      visibleToasts={2}
      style={{ ["--border-radius" as string]: "0px" }}
      toastOptions={{
        duration: 3000,
        style: { borderRadius: "0px" },
        classNames: {
          toast: [
            "group toast",
            "!rounded-none",
            "!border",
            "!border-l-[3px]",
            "!shadow-[0_10px_28px_-10px_rgba(0,0,0,0.28)]",
            "!px-4 !py-3 !pr-10",
            "!text-[0.82rem] !font-medium !leading-snug",
            "!transition-all !duration-200",
            // Sharp high-contrast Light mode
            "!bg-white !border-neutral-900/20 !text-neutral-900",
            // Sharp high-contrast Dark mode
            "dark:!bg-[#0e0e16] dark:!border-white/20 dark:!text-white",
          ].join(" "),
          title: "!font-semibold !text-[0.8rem] !uppercase !tracking-[0.06em]",
          description:
            "!text-[0.76rem] !font-mono !text-neutral-600 dark:!text-neutral-300 !mt-0.5 !truncate !max-w-[230px]",
          icon: "!size-4 !shrink-0",
          actionButton: [
            "!rounded-none !px-3 !py-1.5 !text-[0.7rem] !font-semibold !uppercase !tracking-wider",
            "!bg-neutral-900 !text-white",
            "dark:!bg-white dark:!text-neutral-950",
          ].join(" "),
          cancelButton: [
            "!rounded-none !px-3 !py-1.5 !text-[0.7rem] !font-medium",
            "!bg-neutral-100 !text-neutral-700",
            "dark:!bg-neutral-800 dark:!text-neutral-300",
          ].join(" "),
          closeButton: [
            "!rounded-none !border !left-auto !right-2 !top-1/2 !-translate-y-1/2 !transform",
            "!size-6 !bg-transparent !border-neutral-900/15 !text-neutral-600",
            "hover:!bg-neutral-900 hover:!text-white hover:!border-neutral-900",
            "dark:!border-white/20 dark:!text-neutral-300",
            "dark:hover:!bg-white dark:hover:!text-neutral-950 dark:hover:!border-white",
            "!transition-colors",
          ].join(" "),
          success: "!border-l-emerald-500",
          error: "!border-l-rose-500",
          warning: "!border-l-amber-500",
          info: "!border-l-sky-500",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
