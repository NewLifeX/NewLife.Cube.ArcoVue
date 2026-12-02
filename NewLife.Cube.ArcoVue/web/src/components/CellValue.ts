/**
 * 单元格值渲染：兼容字符串与 VNode。
 *
 * Arco 表格的自定义单元格由渲染函数生成 VNode；直接 `<component :is="vnode">` 不会渲染 VNode，
 * 因此用本组件统一承接：VNode 原样渲染，普通值转文本。
 */
import { defineComponent, h, isVNode, type PropType } from 'vue';

export default defineComponent({
  name: 'CellValue',
  props: {
    // null 表示任意类型：既接受字符串，也接受渲染函数生成的 VNode
    value: null as unknown as PropType<unknown>,
  },
  setup(props) {
    return () => {
      const value = props.value;
      if (isVNode(value)) return value;
      if (Array.isArray(value) && value.length > 0 && value.every((item) => isVNode(item))) return value;
      return h('span', value === null || value === undefined ? '' : String(value));
    };
  },
});
