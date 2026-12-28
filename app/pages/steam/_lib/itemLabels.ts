/** 物品显示名与市场链接。 */
import type { ItemInfo } from './snapshot'

export function display(item: ItemInfo): string {
  const name = item.name.replace(/ \(Profile Background\)$/, '').replace(/ \(Emoticon\)$/, '')
  return name || '未命名物品'
}

/** 详情栏使用的短名称 */
export function shortName(name: string): string {
  const out = name
    .replace(/ \(Profile Background\)$/, '')
    .replace(/ \(Emoticon\)$/, '')
    .replace(/^:+|:+$/g, '')
    .trim()
  return out || '未命名背景'
}

/** 卡内品质标签的中文文案，供样式映射 */
export function steamMarketUrl(key: string): string {
  return 'https://steamcommunity.com/market/listings/753/' + encodeURIComponent(key)
}
