// Chỉ nạp phần ECharts app dùng (cột, tròn, lưới, chú giải, tiêu đề, tooltip, aria, SVG)
// thay cho gói "echarts" đầy đủ. Thêm loại biểu đồ mới thì đăng ký ở đây.
import * as echarts from "echarts/core";
import { BarChart, LineChart, PieChart } from "echarts/charts";
import {
  AriaComponent,
  GridComponent,
  LegendComponent,
  TitleComponent,
  TooltipComponent
} from "echarts/components";
import { LabelLayout } from "echarts/features";
import { SVGRenderer } from "echarts/renderers";

echarts.use([
  BarChart,
  LineChart,
  PieChart,
  AriaComponent,
  GridComponent,
  LegendComponent,
  TitleComponent,
  TooltipComponent,
  LabelLayout,
  SVGRenderer
]);

export { echarts };
