# Mux

**A self-hosted personal assistant that works across your machines.**

<p>
  <img src="assets/mux-desktop.png" width="72%" alt="Mux chat on desktop">
  <img src="assets/mux-mobile.png" width="23%" alt="Mux chat on mobile">
</p>

## Setup

> The GitHub installer will be available with the first release.

**Install the CLI** on each machine where you want to run Mux:

```sh
curl -fsSL https://github.com/SkyIsTheLimit/mux/releases/latest/download/install | sh
```

**Set up the Hub** on your main computer:

```sh
mux install hub
```

This starts the Hub and asks if you want to add a Satellite on the same computer.

**Add a Satellite** on another computer with the CLI installed:

```sh
mux install satellite
```

Enter the Hub URL and a one-use code from `mux satellite invite` on the Hub. Run `mux` on the Hub to see the web app URLs and connected Satellites.

To restart a service, run `mux hub restart` on the Hub or `mux satellite restart` on the Satellite. Your existing setup and pairing are reused.
