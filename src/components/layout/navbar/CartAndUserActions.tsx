import ThemeSwitcherWrapper from "@components/theme/theme-switch";
import CartButton from "@/components/storefront/CartButton";
import UserButton from "@/components/storefront/UserButton";

export function CartAndUserActions() {
  return (
    <div className="flex max-w-fit items-center gap-2 md:gap-3">
      <div className="hidden sm:block">
        <ThemeSwitcherWrapper />
      </div>
      <CartButton className="hidden lg:flex" />
      <UserButton />
    </div>
  );
}
