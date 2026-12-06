Your server racks drawn unit by unit, from three CSV files: devices, racks and alerts.

The dashboard works as soon as it is imported, with sample data for five racks held in its queries. Replace it with
your own files when you are ready.

## What it shows

- The front and rear of each rack, with the PDUs on the side.
- Each device coloured by its temperature, or its current for the PDUs, and in red when it is out of service.
- The active alerts of each device and each rack.
- The free units of each rack, and its power draw against its capacity.

Type a device name in **Highlighted device** to find it, or a height in **Free space (U)** to see where a new device
fits.

## Requirements

- Grafana 13.2 or later
- [Rack elevation](https://grafana.com/grafana/plugins/kentrow-rackelevation-panel/) panel 1.2 or later
- [Infinity](https://grafana.com/grafana/plugins/yesoreyeram-infinity-datasource/) data source 4.1 or later; it needs
  no setting for the sample data

## Use your own data

1. Edit the **Racks** panel. Its three queries are **devices**, **racks** and **alerts**.
2. In each query, set **Source** to **URL** and give the URL of your CSV file. Or keep **Inline** and paste your CSV.
3. Keep the column types: numbers for the positions, heights and values, and **string** for `is_full_depth` and
   `desc_units`.

Only the devices are required: `device`, `rack`, `position` and `u_height` are enough to start. Every column is described
in the [data contract](https://github.com/Kentrow/grafana-rackelevation-panel/blob/main/src/README.md#data-contract).

Questions and bugs: [GitHub issues](https://github.com/Kentrow/grafana-rackelevation-panel/issues).
