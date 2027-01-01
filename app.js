import { BaseApp } from '@zeppos/zml/base-app'

App(
  BaseApp({
    globalData: {
      question: '',
      answer: '',
      // Set by the answer page so the first page starts recording right away.
      recordOnOpen: false,
    },
    onCreate() {},
    onDestroy() {},
  }),
)
