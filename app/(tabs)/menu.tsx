import { useEffect, useState } from "react";
import { StyleSheet } from "react-native";

import { Screen, ScreenHeader } from "@/components/ui";
import { AppSummaryCard, MenuList, type MenuItemData } from "@/features/menu";
import { getLibraryStats, type LibraryStats } from "@/lib/api";

const menuItems: MenuItemData[] = [
  { href: "/", title: "제품별 설명서", icon: "book-outline" },
  { href: "/chat", title: "AI에게 질문하기", icon: "sparkles" },
  { href: "/saved-manuals", title: "저장한 설명서", icon: "bookmark-outline" },
  { href: "/manual-request?returnTo=menu", title: "설명서 요청하기", icon: "add-circle-outline" },
  { href: "/manual-requests", title: "설명서 요청 내역", icon: "time-outline" },
  { href: "/settings", title: "설정", icon: "settings-outline" }
];

export default function MenuScreen() {
  const [stats, setStats] = useState<LibraryStats>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    void getLibraryStats()
      .then(setStats)
      .catch(() => setFailed(true));
  }, []);

  return (
    <Screen scroll hasBottomTab contentContainerStyle={styles.page}>
      <ScreenHeader title="전체 메뉴" description="필요한 서비스를 골라 보세요." />
      <MenuList items={menuItems} />
      <AppSummaryCard stats={stats} failed={failed} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { maxWidth: 800 }
});
