import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";

import { Button, Screen, ScreenHeader, Text } from "@/components/ui";
import { spacing } from "@/theme/tokens";

const sections = [
  {
    title: "채팅과 답변 신고",
    content: "질문에 답하고 후속 질문을 이어가기 위해 서버에 대화 식별자와 질문, 답변, 인용한 근거, 작성 시각을 저장해요. 답변을 신고하면 해당 답변의 식별자, 신고 사유, 입력한 상세 내용과 접수·검토 시각도 기록해요."
  },
  {
    title: "AI 처리와 외부 전송",
    content: "Google Gemini 사용이 가능한 환경에서는 채팅에서 동의한 경우에만 질문을 Google에 보내 검색에 활용할 수 있어요. 답변을 만들 때는 외부 전송이 허용된 설명서 근거도 함께 보낼 수 있어요. 채팅에서 동의를 철회하면 이후 질문부터 외부 전송을 중단해요."
  },
  {
    title: "설명서 요청과 문의",
    content: "설명서를 찾기 위해 요청한 제품명과 입력한 제조사·모델명을 서버에 저장해요. 문의를 보내면 제목과 내용, 입력한 이메일을 접수와 답변에 사용해요. 비밀번호나 주민등록번호 같은 민감한 정보는 입력하지 마세요."
  },
  {
    title: "이 기기에 남는 기록",
    content: "저장한 설명서, 최근 질문한 설명서, 설명서 요청 내역과 접수 확인 정보, 문의 접수 정보, 화면 모드와 서비스 소개 확인 기록을 이 기기나 브라우저에 저장해요. 최근 기록은 채팅의 기록 지우기에서, 저장한 설명서는 저장 목록에서 삭제할 수 있어요."
  },
  {
    title: "서버 기록과 삭제 문의",
    content: "채팅의 대화 삭제로 현재 대화와 관련 신고를 서버에서 지울 수 있어요. 새 대화를 시작하면 이전 대화는 서버에 남고 이 화면에서 직접 삭제할 수 없어요. 설명서 링크를 바꾸거나 앱을 종료하기 전에도 지울 대화가 있다면 먼저 대화 삭제를 선택해 주세요. 설명서 요청 내역이나 도움말 및 문의에서 서버의 요청 또는 문의와 기기의 접수 정보를 함께 삭제할 수 있어요. 이전 대화나 접수 정보가 없는 기록의 확인·삭제는 문의로 요청해 주세요. 접수 토큰이나 인증 정보는 보내지 마세요."
  }
];

export default function PrivacyScreen() {
  const router = useRouter();
  return (
    <Screen scroll contentContainerStyle={styles.page}>
      <Button label="뒤로" leadingIcon="arrow-back" variant="ghost" style={styles.back}
        onPress={() => router.canGoBack() ? router.back() : router.replace("/settings")} />
      <ScreenHeader title="개인정보와 데이터 보관" description="세라프에서 저장하는 정보와 기록을 관리하는 방법을 알려드려요." />
      {sections.map(({ title, content }) => (
        <View key={title} style={styles.section}>
          <Text variant="heading" accessibilityRole="header">{title}</Text>
          <Text color="textSecondary">{content}</Text>
        </View>
      ))}
      <Button label="개인정보 문의하기" leadingIcon="mail-outline" onPress={() => router.push("/support")} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { maxWidth: 800, gap: spacing.lg },
  back: { alignSelf: "flex-start", paddingHorizontal: 0 },
  section: { gap: spacing.sm }
});
