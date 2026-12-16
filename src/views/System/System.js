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
import Alert from '@enact/sandstone/Alert';
import BodyText from '@enact/sandstone/BodyText';
import Button from '@enact/sandstone/Button';
import Item from '@enact/sandstone/Item';
import LS2Request from '@enact/webos/LS2Request';

import {EndPoints} from '../../store/service';
import css from './System.module.less';

// com.webos.service.power2 accepts only these reasons. The texts are
// functions so that each $L() call has a literal string, which the
// translation tools can extract, and is evaluated in the current locale.
const actions = {
	reboot: {
		method: 'reboot',
		reason: 'reset',
		title: () => $L('Reboot'),
		question: () => $L('Reboot the device now?')
	},
	shutdown: {
		method: 'shutdown',
		reason: 'localKey',
		title: () => $L('Shut Down'),
		question: () => $L('Shut down the device now? To start it again, unplug the power and plug it back in, or press the power button if the board has one.')
	}
};

class System extends React.Component {
	constructor (props) {
		super(props);
		this.state = {
			pending: null,
			busy: false,
			error: null
		};
	}

	askReboot = () => this.setState({pending: 'reboot', error: null});
	askShutdown = () => this.setState({pending: 'shutdown', error: null});
	cancel = () => this.setState({pending: null});

	confirm = () => {
		const action = actions[this.state.pending];
		if (!action) {
			return;
		}
		this.setState({busy: true});
		new LS2Request().send({
			service: EndPoints.power,
			method: action.method,
			parameters: {reason: action.reason},
			onFailure: (res) => {
				this.setState({
					busy: false,
					pending: null,
					error: (res && res.errorText) || $L('The request failed')
				});
			}
		});
	};

	render () {
		const {pending, busy, error} = this.state;
		const action = actions[pending];
		return (
			<div className={css.system}>
				{error ? <BodyText className={css.error}>{error}</BodyText> : null}
				<Item onClick={this.askReboot} data-component-id="reboot">{$L('Reboot')}</Item>
				<Item onClick={this.askShutdown} data-component-id="shutdown">{$L('Shut Down')}</Item>
				<Alert
					type="overlay"
					open={!!action}
					title={action ? action.title() : ''}
					onClose={this.cancel}
					buttons={[
						<Button key="ok" disabled={busy} onClick={this.confirm} data-component-id="confirm">
							{busy ? $L('Please wait...') : (action ? action.title() : '')}
						</Button>,
						<Button key="cancel" disabled={busy} onClick={this.cancel} data-component-id="cancel">
							{$L('Cancel')}
						</Button>
					]}
				>
					{action ? action.question() : ''}
				</Alert>
			</div>
		);
	}
}

export default System;
