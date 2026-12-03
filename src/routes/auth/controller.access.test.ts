import {Server} from 'http'
import {AddressInfo} from 'net'
import express from 'express'
import {UserRecord} from 'firebase-admin/auth'
import {authRouter} from './controller'
import FBAuth from '../../services/firebase/FBAuth'
import {checkAccountManagementAccess} from '../../services/masterDataApi'

jest.mock('../../services/firebase/FBAuth', () => ({
	createUser: jest.fn(),
	updateUser: jest.fn(),
	updatePassword: jest.fn(),
}))
jest.mock('../../services/masterDataApi', () => ({
	checkAccountManagementAccess: jest.fn(),
}))

describe('Firebase account management access', () => {
	let server: Server
	let origin: string

	beforeAll((done) => {
		const app = express().use(express.json()).use('/auth', authRouter)
		server = app.listen(0, '127.0.0.1', () => {
			origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
			done()
		})
	})

	afterAll((done) => {
		server.close(done)
	})
	afterEach(() => jest.clearAllMocks())

	const update = (authorization?: string) => fetch(`${origin}/auth/update-password/`, {
		method: 'POST',
		headers: {
			'Content-Type': 'application/json',
			'X-Client-Version': '2.2.2',
			...(authorization ? {authorization} : {}),
		},
		body: JSON.stringify({uid: 'test-target-id', password: 'fake-password'}),
	})

	it('rejects a request without Firebase authentication before contacting the API', async () => {
		expect((await update()).status).toBe(401)
		expect(checkAccountManagementAccess).not.toHaveBeenCalled()
		expect(FBAuth.updatePassword).not.toHaveBeenCalled()
	})

	it('relays the exact target to the API and skips Firebase writes when access is denied', async () => {
		jest.mocked(checkAccountManagementAccess).mockResolvedValue(new Response(null, {status: 403}))

		expect((await update('Bearer test-token')).status).toBe(403)
		expect(checkAccountManagementAccess).toHaveBeenCalledWith('Bearer test-token', '2.2.2', 'test-target-id')
		expect(FBAuth.updatePassword).not.toHaveBeenCalled()
	})

	it('lets Firebase assign the identity of a newly created account', async () => {
		jest.mocked(checkAccountManagementAccess).mockResolvedValue(new Response(null, {status: 204}))
		jest.mocked(FBAuth.createUser).mockResolvedValue({toJSON: () => ({uid: 'firebase-id'})} as UserRecord)
		const account = {
			email: 'driver@example.test',
			emailVerified: true,
			displayName: 'Test Driver',
			phoneNumber: '+12025550147',
			password: 'fake-password',
			disabled: false,
		}
		const response = await fetch(`${origin}/auth/create-user/`, {
			method: 'POST',
			headers: {'Content-Type': 'application/json', 'Authorization': 'Bearer test-token'},
			body: JSON.stringify({...account, uid: 'client-supplied-id'}),
		})
		expect(response.status).toBe(200)
		expect(FBAuth.createUser).toHaveBeenCalledWith(account)
	})
})
