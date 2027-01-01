import { useState } from "react";
import { Linking } from "react-native";

export function useManualLink() {
  const [linkError, setLinkError] = useState(false);

  async function openLink(url: string) {
    setLinkError(false);
    try {
      if (!/^https?:\/\//i.test(url)) throw new Error("Unsupported link protocol");
      await Linking.openURL(url);
    } catch {
      setLinkError(true);
    }
  }

  return { linkError, openLink };
}
