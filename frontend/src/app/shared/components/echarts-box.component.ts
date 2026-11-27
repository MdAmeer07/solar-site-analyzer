import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnChanges,
  OnDestroy,
  Output,
  SimpleChanges,
  ViewChild,
} from '@angular/core';
import * as echarts from 'echarts';

@Component({
  selector: 'app-echarts-box',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      #host
      class="chart-host"
      [style.height.px]="height"
      role="img"
      [attr.aria-label]="ariaLabel"
    ></div>
  `,
  styles: [
    `
      :host {
        display: block;
        width: 100%;
      }
      .chart-host {
        width: 100%;
        min-height: 180px;
      }
    `,
  ],
})
export class EchartsBoxComponent implements AfterViewInit, OnChanges, OnDestroy {
  @ViewChild('host', { static: true }) host!: ElementRef<HTMLDivElement>;
  @Input({ required: true }) option!: echarts.EChartsCoreOption;
  @Input() height = 280;
  @Input() ariaLabel = 'Analytical chart';
  @Output() chartClick = new EventEmitter<unknown>();

  private chart?: echarts.ECharts;
  private resizeObserver?: ResizeObserver;

  ngAfterViewInit(): void {
    this.chart = echarts.init(this.host.nativeElement, undefined, { renderer: 'canvas' });
    this.chart.on('click', (params) => this.chartClick.emit(params));
    if (this.option) {
      this.chart.setOption(this.option, { notMerge: true });
    }
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this.chart?.resize();
      });
      this.resizeObserver.observe(this.host.nativeElement);
    }
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['option'] && this.chart && this.option) {
      this.chart.setOption(this.option, { notMerge: true });
    }
    if (changes['height'] && this.chart) {
      setTimeout(() => this.chart?.resize(), 20);
    }
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
    this.chart?.dispose();
  }
}
