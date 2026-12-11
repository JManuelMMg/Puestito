import Link from "next/link";
import MobileMenu from "./MobileMenu";
import { listCategories } from "@/lib/storefront/queries";

export const dynamic = "force-dynamic";

export async function CategoriesMenu({ type }: { type?: "mobile" | "desktop" }) {
  const categories = await listCategories();

  const menuData = [
    { id: "all", name: "Todos", slug: "" },
    ...categories.slice(0, 6).map((c) => ({
      id: c.id,
      name: c.name,
      slug: `?categoria=${c.id}`,
    })),
  ];

  return (
    <>
      {(type === "mobile" || !type) && <MobileMenu menu={menuData} />}
      {(type === "desktop" || !type) && (
        <ul className="hidden gap-4 text-sm md:items-center lg:flex xl:gap-6">
          {menuData.map((item) => (
            <li key={item.id + item.name}>
              <Link
                className="text-nowrap relative text-selected-black before:absolute before:bottom-0 before:left-0 before:h-px before:w-0 before:bg-current before:transition-all before:duration-300 before:content-[''] hover:text-black hover:before:w-full dark:text-selected-white dark:hover:text-neutral-300"
                href={item.slug ? `/productos${item.slug}` : "/productos"}
                prefetch={true}
                aria-label={`Ver ${item.name}`}
              >
                {item.name}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
