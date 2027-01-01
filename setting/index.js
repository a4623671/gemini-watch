// The settings page shown in the Zepp App on the phone.
import { DEFAULT_MODEL, KEY_API, KEY_MODEL, KEY_TEST, KEY_TEST_RESULT } from '../shared/config.js'
import { cleanKey, cleanModel } from '../shared/gemini.js'

const STYLE = {
  page: { padding: '16px' },
  card: { background: '#ffffff', borderRadius: '12px', padding: '16px', marginBottom: '12px' },
  title: { fontSize: '17px', fontWeight: '700', color: '#1c1c1e', marginBottom: '6px' },
  note: { fontSize: '14px', color: '#55555c', lineHeight: '21px', marginBottom: '10px' },
  good: { fontSize: '14px', color: '#1b6e35', lineHeight: '21px', marginTop: '8px' },
  bad: { fontSize: '14px', color: '#b3261e', lineHeight: '21px', marginTop: '8px' },
  label: { fontSize: '13px', color: '#55555c' },
  input: {
    height: '42px',
    border: '1px solid #c9c9d0',
    borderRadius: '8px',
    padding: '0 10px',
    marginTop: '4px',
    color: '#1c1c1e',
  },
  button: {
    height: '44px',
    borderRadius: '10px',
    background: '#1a66d9',
    color: '#ffffff',
    fontSize: '16px',
    marginTop: '12px',
  },
  link: { fontSize: '14px', color: '#1a66d9' },
}

function paragraph(style, text) {
  return Text({ paragraph: true, style }, text)
}

AppSettingsPage({
  build(props) {
    const storage = props.settingsStorage
    const key = cleanKey(storage.getItem(KEY_API))
    const model = cleanModel(storage.getItem(KEY_MODEL))
    const result = String(storage.getItem(KEY_TEST_RESULT) || '')

    const save = (name, value) => {
      storage.setItem(name, value)
      storage.setItem(KEY_TEST_RESULT, '')
    }

    return View({ style: STYLE.page }, [
      View({ style: STYLE.card }, [
        paragraph(STYLE.title, 'Gemini API 金鑰'),
        paragraph(STYLE.note, '到 Google AI Studio 建一把金鑰，複製後貼在這裡。金鑰只存在這支手機的 Zepp App，不會傳到手錶。'),
        Link({ source: 'https://aistudio.google.com/api-keys' }, [Text({ style: STYLE.link }, '打開 Google AI Studio')]),
        TextInput({
          label: key ? '換一把金鑰' : '貼上金鑰',
          value: '',
          placeholder: '點這裡貼上',
          labelStyle: STYLE.label,
          subStyle: STYLE.input,
          onChange: (value) => {
            if (cleanKey(value)) save(KEY_API, cleanKey(value))
          },
        }),
        key
          ? paragraph(STYLE.good, `已儲存，結尾是 ${key.slice(-4)}`)
          : paragraph(STYLE.bad, '還沒有金鑰，手錶現在不能問問題。'),
        ...(key
          ? [
              Button({
                label: '刪除金鑰',
                style: { ...STYLE.button, background: '#e9e9ee', color: '#1c1c1e' },
                onClick: () => save(KEY_API, ''),
              }),
            ]
          : []),
      ]),
      View({ style: STYLE.card }, [
        paragraph(STYLE.title, '模型'),
        TextInput({
          label: `模型名稱，清空就用 ${DEFAULT_MODEL}`,
          value: model,
          labelStyle: STYLE.label,
          subStyle: STYLE.input,
          onChange: (value) => save(KEY_MODEL, String(value || '').trim()),
        }),
      ]),
      View({ style: STYLE.card }, [
        paragraph(STYLE.title, '測試'),
        paragraph(STYLE.note, '從手機送一句話給 Gemini，確認金鑰和模型能用。按了沒反應，就先在手錶上打開這個 App 再按一次。'),
        Button({
          label: '測試金鑰',
          style: STYLE.button,
          onClick: () => storage.setItem(KEY_TEST, String(Date.now())),
        }),
        ...(result ? [paragraph(result.startsWith('可以用') ? STYLE.good : STYLE.note, result)] : []),
      ]),
    ])
  },
})
