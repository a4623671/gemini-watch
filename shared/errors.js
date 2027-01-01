// What the person reads for each failure. `resend` means the same recording can be sent again.
const TEXT = {
  MIC_DENIED: ['不能用麥克風', '請在手錶的設定裡，允許這個 App 使用麥克風。', false],
  MIC_FAILED: ['錄音沒成功', '麥克風可能正被別的功能使用，請再錄一次。', false],
  EMPTY_RECORDING: ['沒有錄到聲音', '按下按鈕、看到秒數後再開始說。', false],
  NO_SPEECH: ['沒聽清楚', '沒聽到問題，靠近手錶再說一次。', false],
  BAD_AUDIO: ['錄音檔看不懂', '錄音格式和預期的不一樣，請再錄一次。', false],
  TOO_LONG: ['錄音太長', '請把問題縮短再說一次。', false],
  PHONE_LOST: ['連不到手機', '確認藍牙開著，手機的 Zepp App 在執行。', true],
  NO_KEY: ['還沒填金鑰', '到手機的 Zepp App，在這個 App 的設定裡貼上金鑰。', true],
  BAD_KEY: ['金鑰不能用', 'Google 不接受這把金鑰，請到手機的設定頁重貼。', true],
  BAD_MODEL: ['找不到模型', '請到手機的設定頁，檢查模型名稱。', true],
  QUOTA: ['用量到上限', 'Google 說請求太多或額度用完，晚點再試。', true],
  BUSY: ['Google 忙線中', 'Gemini 暫時沒辦法回答，等一下再試。', true],
  NETWORK: ['手機沒有網路', '手機連不到 Google，檢查網路後再試。', true],
  TIMEOUT: ['等太久了', 'Gemini 一直沒有回答，再試一次。', true],
  BLOCKED: ['Gemini 不回答', '這題被 Google 的安全規則擋下，換個問法。', false],
  EMPTY_ANSWER: ['沒有答案', 'Gemini 回了空白，再試一次。', true],
  BAD_REQUEST: ['Google 退回請求', '檢查手機設定頁的模型名稱，再試一次。', true],
  UNKNOWN: ['出了點問題', '再試一次，還是不行就重開這個 App。', true],
}

export function describeError(code) {
  const row = TEXT[code] || TEXT.UNKNOWN
  return { title: row[0], detail: row[1], resend: row[2] }
}
