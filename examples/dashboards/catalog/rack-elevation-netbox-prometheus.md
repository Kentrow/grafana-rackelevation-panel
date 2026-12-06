The racks of a NetBox site drawn unit by unit, with the live state of each device from Prometheus.

NetBox says where the devices are, Prometheus says how they are. The panel matches them by device name, without any
transformation.

## What it shows

- The front and rear of every rack of the site picked in **Site**, with the same placement as in NetBox.
- Each device in service, out of service or not monitored.
- The firing alerts of each device and each rack.
- On hover, the model, role, units, NetBox status and alerts of a device. On click, a link to its NetBox page.

## Requirements

- Grafana 13.2 or later
- [Rack elevation](https://grafana.com/grafana/plugins/kentrow-rackelevation-panel/) panel 1.2 or later
- [Infinity](https://grafana.com/grafana/plugins/yesoreyeram-infinity-datasource/) data source 4.1 or later
- NetBox with its GraphQL API enabled (checked on NetBox 4.7)
- Prometheus, with a `device` label holding the NetBox name of the device

## Setup

1. Create an Infinity data source with the URL of your NetBox, such as `https://netbox.example.com`. Add a secure
   `Authorization` header: `Bearer nbt_<key>.<token>` for the v2 tokens of NetBox 4.5 and later, `Token <token>` for
   the older ones. A read-only token is enough.
2. Import the dashboard, and pick this data source and your Prometheus.
3. In the dashboard settings, set the `netbox_url` variable to the URL of your NetBox, for the links.

## Adapt the state and the alerts

- **State**: the **health** query reads `up{device!=""}`. For another metric that is 1 when the device is up and 0 when it
  is down, change the query, then map **status** to the name of the metric in the **Columns** options of the panel.
- **No health metric**: clear the **status** mapping to take the status of NetBox.
- **Alerts**: the **alerts** query reads the firing Prometheus alerts that have a `device` label.

Every option is described in the
[documentation of the panel](https://github.com/Kentrow/grafana-rackelevation-panel/blob/main/src/README.md).
Questions and bugs: [GitHub issues](https://github.com/Kentrow/grafana-rackelevation-panel/issues).
