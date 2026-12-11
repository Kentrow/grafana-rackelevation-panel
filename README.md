# Rack elevation panel for Grafana

[![Catalog](https://img.shields.io/badge/dynamic/json?logo=grafana&label=catalog&prefix=v&color=F47A20&query=%24.version&url=https%3A%2F%2Fgrafana.com%2Fapi%2Fplugins%2Fkentrow-rackelevation-panel)](https://grafana.com/grafana/plugins/kentrow-rackelevation-panel/)
[![Downloads](https://img.shields.io/badge/dynamic/json?logo=grafana&label=downloads&color=F47A20&query=%24.downloads&url=https%3A%2F%2Fgrafana.com%2Fapi%2Fplugins%2Fkentrow-rackelevation-panel)](https://grafana.com/grafana/plugins/kentrow-rackelevation-panel/)
[![CI](https://github.com/Kentrow/grafana-rackelevation-panel/actions/workflows/ci.yml/badge.svg)](https://github.com/Kentrow/grafana-rackelevation-panel/actions/workflows/ci.yml)
[![Grafana](https://img.shields.io/badge/dynamic/json?logo=grafana&label=Grafana&color=F47A20&query=%24.dependencies.grafanaDependency&url=https%3A%2F%2Fraw.githubusercontent.com%2FKentrow%2Fgrafana-rackelevation-panel%2Fmain%2Fsrc%2Fplugin.json)](https://grafana.com/docs/grafana/latest/)
[![License](https://img.shields.io/github/license/Kentrow/grafana-rackelevation-panel)](LICENSE)

Front and rear views of your racks, unit by unit, placed from your inventory data (NetBox, Nautobot, SQL, CSV...) and
coloured by device state or by any metric with the standard Grafana field config.

![Tour of the demo dashboard: device card on hover, highlight with a wildcard, data links and keyboard](src/img/demo.gif)

**[Install it from the Grafana plugin catalog](https://grafana.com/grafana/plugins/kentrow-rackelevation-panel/)**, or with
`grafana cli plugins install kentrow-rackelevation-panel`.

**[User documentation](src/README.md)**: quick start, data contract, colours, interactions and recipes for CSV,
NetBox, Nautobot, Prometheus, Zabbix and LibreNMS. It is also the page of the plugin in the Grafana catalog.

## Try it locally

Requirements: Node.js 24.5 or later, and Docker.

```bash
npm install
npm run build
docker compose up
```

Then open <http://localhost:3000> (anonymous access, no login) and the dashboards tagged `rack-elevation`:

- **Rack elevation demo**: front view, both faces with alerts and power gauges, role filter, temperature thresholds,
  data links on the devices and the racks. Type `sw-a1-*` in **Highlighted device** to highlight a family of devices,
  or `4` in **Free space (U)** to see where a 4U device fits.
- **Rack elevation fixtures**: one panel per reference data set: faces, descending numbering, 0U band, overlaps and
  overflows, child devices, 10-inch rack, 30 racks of 1000 devices, Prometheus frames.
- **Rack elevation live (Prometheus)**: the PromQL recipes on live metrics from a small exporter, with alerts firing
  now and then.

Everything comes from TestData and from the Prometheus and exporter containers of `docker-compose.yaml`: no account,
no external service.

The [examples/dashboards](examples/dashboards) folder holds dashboards to import into your own Grafana: from CSV files,
and from NetBox and Prometheus, also published on grafana.com as
[26196](https://grafana.com/grafana/dashboards/26196/) and [26197](https://grafana.com/grafana/dashboards/26197/). They
are written by `npm run dashboards`, as the dashboards above.

## Feedback and contributing

Bugs and ideas are welcome in the [issues](https://github.com/Kentrow/grafana-rackelevation-panel/issues). To work on
the code, see [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[Apache 2.0](LICENSE)
