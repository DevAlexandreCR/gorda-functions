import {Request, RequestHandler, Response, Router} from 'express'
import {logger} from 'firebase-functions'
import {validationResult} from 'express-validator'
import FBAuth from '../../services/firebase/FBAuth'
import {UserType} from '../../types/UserType'
import {createValidator} from '../validators/users/CreateValidator'
import {enableValidator} from '../validators/users/EnableValidator'
import {updateEmailValidator, updatePasswordValidator} from '../validators/users/UpdateEmailValidator'
import {checkAccountManagementAccess} from '../../services/masterDataApi'

// eslint-disable-next-line new-cap
const controller = Router()

const requireAccountManagementAccess: RequestHandler = async (req, res, next) => {
	const authorization = req.get('authorization')
	if (!authorization?.match(/^Bearer \S+$/i)) return res.sendStatus(401)

	const creating = req.path.replace(/\/+$/, '') === '/create-user'
	const uid = creating ? undefined : req.body?.uid
	if (!creating && (typeof uid !== 'string' || !uid || uid.length > 128)) return res.sendStatus(400)

	try {
		const response = await checkAccountManagementAccess(authorization, req.get('x-client-version') ?? '', uid)
		if (response.status === 204) return next()
		if (response.status === 426) return res.status(426).json(await response.json())
		if (response.status === 401 || response.status === 403) return res.sendStatus(response.status)
		return res.sendStatus(503)
	} catch {
		logger.error('Could not verify account management access')
		return res.sendStatus(503)
	}
}

controller.use(requireAccountManagementAccess)

controller.post('/create-user', createValidator, async (req: Request, res: Response) => {
	logger.info(`create user ${req.body.toString()}`, {structuredData: true})
	const errors = validationResult(req)

	if (!errors.isEmpty()) {
		return res.status(400).json({
			status: 'ERROR',
			data: errors.array(),
		})
	}

	const {email, emailVerified, displayName, phoneNumber, password, disabled} = req.body as UserType
	const account = {email, emailVerified, displayName, phoneNumber, password, disabled}
	await FBAuth.createUser(account).then((user) => {
		return res.status(200).json({
			status: 'OK',
			data: user.toJSON(),
		})
	}).catch((e) => {
		logger.error(`create user ${e.message}`, {structuredData: true})
		return res.status(500).json({
			status: 'FAILED',
			data: e.message,
		})
	})

	return res.end()
})

controller.post('/enable-user', enableValidator, async (req: Request, res: Response) => {
	logger.info(`enable user ${req.body.uid}`, {structuredData: false})
	const errors = validationResult(req)

	if (!errors.isEmpty()) {
		return res.status(400).json({
			status: 'ERROR',
			data: errors.array(),
		})
	}

	await FBAuth.updateUser(req.body.uid, {disabled: req.body.disabled}).then((user) => {
		return res.status(200).json({
			status: 'OK',
			data: user.toJSON(),
		})
	}).catch((e) => {
		return res.status(500).json({
			status: 'FAILED',
			data: e.message,
		})
	})

	return res.end()
})

controller.post('/update-email', updateEmailValidator, async (req: Request, res: Response) => {
	logger.info(`update email user ${req.body.email}`, {structuredData: false})
	const errors = validationResult(req)

	if (!errors.isEmpty()) {
		return res.status(400).json({
			status: 'ERROR',
			data: errors.array(),
		})
	}

	await FBAuth.updateUser(req.body.uid, {email: req.body.email, emailVerified: true}).then((user) => {
		return res.status(200).json({
			status: 'OK',
			data: user.toJSON(),
		})
	}).catch((e) => {
		return res.status(500).json({
			status: 'FAILED',
			data: e.message,
		})
	})

	return res.end()
})

controller.post('/update-password', updatePasswordValidator, async (req: Request, res: Response) => {
	logger.info(`update password user ${req.body.uid}`, {structuredData: false})
	const errors = validationResult(req)

	if (!errors.isEmpty()) {
		return res.status(422).json({
			status: 'ERROR',
			data: errors.array(),
		})
	}

	await FBAuth.updatePassword(req.body.uid, {password: req.body.password}).then((user) => {
		return res.status(200).json({
			status: 'OK',
			data: user.toJSON(),
		})
	}).catch((e) => {
		return res.status(500).json({
			status: 'FAILED',
			data: e.message,
		})
	})

	return res.end()
})

export const authRouter = controller
