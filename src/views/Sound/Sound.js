// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
// http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0

import React from 'react';
import $L from '@enact/i18n/$L';
import BodyText from '@enact/sandstone/BodyText';
import Heading from '@enact/sandstone/Heading';
import RadioItem from '@enact/sandstone/RadioItem';
import Slider from '@enact/sandstone/Slider';
import SwitchItem from '@enact/sandstone/SwitchItem';
import LS2Request from '@enact/webos/LS2Request';

import {EndPoints} from '../../store/service';
import css from './Sound.module.less';

// How long the volume slider must be still before the volume is sent
const VOLUME_DELAY = 200;

// Readable names for the outputs and inputs audiod reports. Functions, so
// that $L() gets literal strings the translation tools can extract.
const deviceLabels = {
	pcm_output: () => $L('HDMI 0'),
	pcm_output1: () => $L('HDMI 1'),
	pcm_headphone: () => $L('Headphones'),
	pcm_input: () => $L('Built-in microphone'),
	bluetooth_speaker0: () => $L('Bluetooth speaker'),
	usb_speaker0: () => $L('USB speaker'),
	usb_speaker1: () => $L('USB speaker 2'),
	usb_mic0: () => $L('USB microphone'),
	usb_mic1: () => $L('USB microphone 2')
};

const deviceLabel = (device) => {
	const name = deviceLabels[device.deviceName];
	const label = name ? name() : device.deviceName;
	const detail = device.deviceNameDetail;
	if (!device.connected) {
		return label + ' (' + $L('not connected') + ')';
	}
	if (detail && detail !== device.deviceName) {
		return label + ' (' + detail + ')';
	}
	return label;
};

class Sound extends React.Component {
	constructor (props) {
		super(props);
		this.state = {
			loaded: false,
			error: null,
			outputs: [],
			inputs: [],
			volume: 0,
			muted: false,
			activeOutput: ''
		};
		this.requests = [];
	}

	componentDidMount () {
		this.requests.push(new LS2Request().send({
			service: EndPoints.audio,
			method: 'listSupportedDevices',
			parameters: {query: 'all', subscribe: true},
			onSuccess: this.handleDeviceList,
			onFailure: this.handleFailure
		}));
		this.requests.push(new LS2Request().send({
			service: EndPoints.audio + '/master',
			method: 'getVolume',
			parameters: {subscribe: true},
			onSuccess: this.handleVolume
		}));
	}

	componentWillUnmount () {
		// Leaving the panel mid-drag still applies the last value
		if (this.volumeTimer) {
			this.sendVolume();
		}
		this.requests.forEach((request) => request.cancel());
		this.requests = [];
	}

	handleDeviceList = (res) => {
		const list = (res && res.deviceList) || [];
		// Only display 0 has a screen; list every device audiod supports there.
		// Unplugged ones are shown greyed out (audiod ignores a switch to them),
		// with the connected ones first.
		const usable = list
			.filter((d) => d.displayId === undefined || d.displayId === 0)
			.sort((a, b) => Number(Boolean(b.connected)) - Number(Boolean(a.connected)));
		this.setState({
			loaded: true,
			error: null,
			outputs: usable.filter((d) => d.type === 'output'),
			inputs: usable.filter((d) => d.type === 'input')
		});
	};

	handleVolume = (res) => {
		const status = res && res.volumeStatus;
		if (status) {
			this.setState({
				// Keep the slider where the user is moving it until that value is sent
				volume: this.volumeTimer ? this.state.volume : status.volume,
				muted: status.muted,
				activeOutput: status.soundOutput
			});
		}
	};

	handleFailure = (res) => {
		this.setState({loaded: true, error: (res && res.errorText) || $L('The audio service did not answer')});
	};

	selectOutput = (deviceName) => {
		new LS2Request().send({
			service: EndPoints.audio,
			method: 'setSoundOutput',
			parameters: {soundOutput: deviceName},
			onFailure: this.handleFailure
		});
	};

	selectInput = (deviceName) => {
		new LS2Request().send({
			service: EndPoints.audio,
			method: 'setSoundInput',
			parameters: {soundInput: deviceName},
			onFailure: this.handleFailure
		});
	};

	// The slider fires onChange on every step of a drag. Send only the value it
	// settles on, once it has been still for VOLUME_DELAY ms.
	handleVolumeChange = ({value}) => {
		this.setState({volume: value});
		this.pendingVolume = value;
		clearTimeout(this.volumeTimer);
		this.volumeTimer = setTimeout(this.sendVolume, VOLUME_DELAY);
	};

	sendVolume = () => {
		clearTimeout(this.volumeTimer);
		this.volumeTimer = null;
		const volume = this.pendingVolume;
		this.pendingVolume = null;
		if (volume !== null && volume !== undefined && this.state.activeOutput) {
			new LS2Request().send({
				service: EndPoints.audio + '/master',
				method: 'setVolume',
				parameters: {soundOutput: this.state.activeOutput, volume}
			});
		}
	};

	handleMuteToggle = ({selected}) => {
		this.setState({muted: selected});
		if (this.state.activeOutput) {
			new LS2Request().send({
				service: EndPoints.audio + '/master',
				method: 'muteVolume',
				parameters: {soundOutput: this.state.activeOutput, mute: selected}
			});
		}
	};

	renderDevices (devices, onSelect, emptyText, idPrefix) {
		if (!this.state.loaded) {
			return <BodyText>{$L('Loading...')}</BodyText>;
		}
		if (devices.length === 0) {
			return <BodyText>{emptyText}</BodyText>;
		}
		return devices.map((device) => (
			<RadioItem
				key={device.deviceName}
				selected={device.active}
				disabled={!device.connected}
				onToggle={() => onSelect(device.deviceName)}
				data-component-id={idPrefix + '-' + device.deviceName}
			>
				{deviceLabel(device)}
			</RadioItem>
		));
	}

	render () {
		const {error, volume, muted, activeOutput} = this.state;
		return (
			<div className={css.sound}>
				{error ? <BodyText className={css.error}>{error}</BodyText> : null}
				<Heading showLine size="small">{$L('Audio Output')}</Heading>
				{this.renderDevices(this.state.outputs, this.selectOutput, $L('No audio output connected'), 'output')}
				<Heading showLine size="small" className={css.section}>{$L('Volume')}</Heading>
				<Slider
					className={css.slider}
					min={0}
					max={100}
					step={1}
					value={volume}
					disabled={!activeOutput || muted}
					onChange={this.handleVolumeChange}
					data-component-id="volume"
				/>
				<SwitchItem selected={muted} disabled={!activeOutput} onToggle={this.handleMuteToggle} data-component-id="mute">
					{$L('Mute')}
				</SwitchItem>
				<Heading showLine size="small" className={css.section}>{$L('Audio Input')}</Heading>
				{this.renderDevices(this.state.inputs, this.selectInput, $L('No microphone connected. Plug in a USB microphone to use one.'), 'input')}
			</div>
		);
	}
}

export default Sound;
